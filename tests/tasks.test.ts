import { test } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../server/app.js";
import { Azure, RequestGate } from "../server/azure.js";
import { Store } from "../server/store.js";
import { Tasks } from "../server/tasks.js";
import { account, credentials, testConfig } from "./fixtures.js";

test("admin deletion waits for queued and running member work", async () => {
  const store = new Store(testConfig, true);
  const azure = new Azure(
    new RequestGate(0),
    async () => {
      throw new Error("No cloud calls expected");
    },
    async () => "mock",
  );
  const { app, tasks } = await buildApp(testConfig, { store, azure });
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    const login = await app.inject({
      method: "POST",
      url: "/api/login",
      payload: {
        email: testConfig.adminEmail,
        password: testConfig.adminPassword,
      },
    });
    const session = login.json();
    const headers = {
      cookie: login.cookies[0].name + "=" + login.cookies[0].value,
      "x-csrf-token": session.csrf,
    };
    const member = store.createUser(
      "member@example.test",
      testConfig.adminPassword,
    );
    store.saveAccount(member.id, account, credentials);
    const remove = () =>
      app.inject({ method: "DELETE", url: "/api/users/" + member.id, headers });
    const admin = session.user.id;
    store.saveAccount(admin, { ...account, id: "other" }, credentials);
    tasks.enqueue(admin, "other", "block", "other", () => hold);
    let finish!: () => void;
    const running = new Promise<void>((resolve) => {
      finish = resolve;
    });
    let started!: () => void;
    const start = new Promise<void>((resolve) => {
      started = resolve;
    });
    tasks.enqueue(member.id, account.id, "mock", account.label, async () => {
      started();
      await running;
    });
    try {
      assert.equal((await remove()).statusCode, 409);
      assert.equal(store.tasks(member.id)[0].status, "queued");
      release();
      await start;
      assert.equal((await remove()).statusCode, 409);
      assert.equal(store.tasks(member.id)[0].status, "running");
      assert.equal(store.accounts(member.id).length, 1);
    } finally {
      release();
      finish();
      await tasks.idle();
    }
    assert.equal((await remove()).statusCode, 200);
    assert.deepEqual(store.accounts(member.id), []);
  } finally {
    release();
    await app.close();
  }
});

test("stale closures cannot run after deletion, interruption or account removal", async (t) => {
  const store = new Store(testConfig, true);
  t.after(() => store.db.close());
  const tasks = new Tasks(store);
  const owner = store.managedUsers()[0].id;
  let calls = 0;
  for (const action of ["deleted", "interrupted", "detached"]) {
    store.saveAccount(owner, account, credentials);
    const id = tasks.enqueue(
      owner,
      account.id,
      action,
      account.label,
      async () => {
        calls++;
      },
    );
    if (action === "deleted")
      store.db.prepare("DELETE FROM tasks WHERE id=?").run(id);
    if (action === "interrupted")
      store.db
        .prepare("UPDATE tasks SET status='interrupted' WHERE id=?")
        .run(id);
    if (action === "detached")
      store.db.prepare("DELETE FROM accounts WHERE id=?").run(account.id);
    await tasks.idle();
    assert.equal(calls, 0);
    if (action !== "deleted")
      assert.equal(
        store.tasks(owner).find((row) => row.id === id)?.status,
        "interrupted",
      );
  }
});

test("claim and failure-write exceptions do not poison later tasks", async (t) => {
  const store = new Store(testConfig, true);
  t.after(() => store.db.close());
  const tasks = new Tasks(store);
  const owner = store.managedUsers()[0].id;
  const calls: string[] = [];
  const log = t.mock.method(console, "error", () => {});
  store.db.exec(`
    CREATE TRIGGER simulate_io BEFORE UPDATE ON tasks
    WHEN OLD.kind='unwritable' OR (OLD.kind='claim' AND NEW.status='running')
    BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END;
  `);
  for (const kind of ["claim", "unwritable", "healthy"]) {
    store.saveAccount(
      owner,
      { ...account, id: kind, label: kind },
      credentials,
    );
    tasks.enqueue(owner, kind, kind, kind, async () => {
      calls.push(kind);
    });
  }
  await tasks.idle();
  assert.deepEqual(calls, ["healthy"]);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(
    store.tasks(owner).find((row) => row.kind === "claim")?.status,
    "failed",
  );
  assert.equal(
    store.tasks(owner).find((row) => row.kind === "healthy")?.status,
    "succeeded",
  );
});

test("audit failure rolls back the task reservation", async (t) => {
  const store = new Store(testConfig, true);
  t.after(() => store.db.close());
  const tasks = new Tasks(store);
  const owner = store.managedUsers()[0].id;
  store.saveAccount(owner, account, credentials);
  store.db.exec(
    "CREATE TRIGGER no_audit BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT, 'synthetic failure'); END;",
  );
  assert.throws(
    () =>
      tasks.enqueue(owner, account.id, "mock", account.label, async () => {}),
    /synthetic failure/,
  );
  assert.deepEqual(store.tasks(owner), []);
});
