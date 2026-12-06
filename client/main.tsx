import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Alert,
  Avatar,
  Button,
  Chip,
  Checkbox,
  CircularProgress,
  CssBaseline,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControlLabel,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ThemeProvider,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookmarkPlus,
  Bot,
  Check,
  CheckCheck,
  ChevronRight,
  Cloud,
  CloudCog,
  Copy,
  Database,
  ExternalLink,
  Folder,
  Gauge,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  Ticket,
  Trash2,
  UserCheck,
  UserX,
  X,
  Zap,
} from "lucide-react";
import type {
  Account,
  TaskItemResult,
  Audit,
  Invite,
  Json,
  Location,
  ManagedUser,
  MetricPoint,
  Overview,
  Session,
  Sku,
  Task,
  User,
  VirtualMachine,
  VmPreset,
} from "../shared/types.js";
import type { CreateVm } from "../shared/validation.js";
import {
  fallbackImages,
  looksLikeWindows,
  type ImageOption,
} from "../shared/images.js";
import { api, setCsrf } from "./api.js";
import { makeTheme } from "./theme.js";
import "./styles.css";
import BillingCard from "./BillingCard.js";
import RegionSelect from "./RegionSelect.js";
import GroupDeleteDialog from "./GroupDeleteDialog.js";
import VmCleanupOptions, { type VmCleanupChoice } from "./VmCleanupOptions.js";
import IpReplacementOptions, {
  type IpReplacementChoice,
} from "./IpReplacementOptions.js";
import InlineTask from "./InlineTask.js";
import { useInlineTask } from "./useInlineTask.js";
const MetricsChart = lazy(() => import("./MetricsChart.js"));
const AiPage = lazy(() => import("./AiPage.js"));

type Page =
  | "overview"
  | "accounts"
  | "machines"
  | "create"
  | "ai"
  | "resources"
  | "quota"
  | "tasks"
  | "settings";
const date = (value: number | null) =>
  value
    ? new Date(value).toLocaleString("zh-CN", { hour12: false })
    : "尚未同步";
const stateLabel: Record<string, string> = {
  running: "运行中",
  deallocated: "已释放",
  stopped: "已停止",
  starting: "启动中",
  stopping: "停止中",
  unknown: "未知",
  Enabled: "可用",
  Disabled: "已停用",
  Warned: "受限",
  queued: "排队中",
  runningTask: "执行中",
  succeeded: "已完成",
  failed: "失败",
  interrupted: "已中断",
};
function Status({ value }: { value: string }) {
  return (
    <Chip
      size="small"
      className={`status status-${value}`}
      label={
        <span className="status-label">
          <span />
          {stateLabel[value] ?? value}
        </span>
      }
    />
  );
}
function Empty({
  title = "这里还没有内容",
  description = "接入账户并同步后，你的资源会显示在这里。",
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-symbol">
        <Cloud size={30} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
function Heading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Paper className="panel">
      <div className="panel-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </Paper>
  );
}
function useLoad<T>(loader: () => Promise<T>, deps: unknown[]) {
  const sequence = useRef(0);
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await loader();
      if (id === sequence.current) setData(result);
    } catch (e) {
      if (id === sequence.current) setError((e as Error).message);
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, deps);
  useEffect(() => {
    void reload();
    return () => {
      sequence.current++;
    };
  }, [reload]);
  return { data, error, loading, reload };
}
function LoadError({ error }: { error: string }) {
  return error ? (
    <Alert severity="error" sx={{ mb: 2 }}>
      {error}
    </Alert>
  ) : null;
}

function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [repeat, setRepeat] = useState(""),
    [inviteCode, setInviteCode] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [registrationOpen, setRegistrationOpen] = useState(false);
  useEffect(() => {
    api<Session>("/session")
      .then((session) => {
        setCsrf(session.csrf);
        setRegistrationOpen(session.registrationOpen);
      })
      .catch(() => undefined);
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "register") {
        if (password !== repeat) throw new Error("两次输入的密码不一致");
        await api("/register", "POST", { email, password, inviteCode });
        setNotice("注册成功，请使用新账户登录。");
        setMode("login");
        setInviteCode("");
        setRepeat("");
        return;
      }
      const session = await api<Session>("/login", "POST", { email, password });
      setCsrf(session.csrf);
      onLogin(session);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-layout">
      <section className="login-art">
        <div className="brand">
          <div className="brand-mark">
            <Cloud />
          </div>
          azpanel<span>2.0</span>
        </div>
        <div className="login-story">
          <div className="eyebrow">A LITTLE LESS COMPLEXITY.</div>
          <h1>
            你的云端，
            <br />
            井然有序。
          </h1>
          <p>
            从一个工作空间，连接你的基础设施。
            <br />
            更清晰的状态，更从容的管理。
          </p>
          <div className="orbit">
            <div className="orbit-ring" />
            <div className="orbit-core">
              <Cloud size={62} strokeWidth={1.3} />
            </div>
            <div className="orbit-node node-one">
              <Server />
            </div>
            <div className="orbit-node node-two">
              <ShieldCheck />
            </div>
            <div className="orbit-node node-three">
              <Database />
            </div>
          </div>
        </div>
        <div className="login-foot">OPEN SOURCE · BUILT FOR YOUR CLOUD</div>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div className="login-icon">
            {mode === "login" ? <KeyRound size={28} /> : <Ticket size={28} />}
          </div>
          <Typography variant="h4">
            {mode === "login" ? "欢迎回来" : "使用邀请码注册"}
          </Typography>
          <p className="muted">
            {mode === "login"
              ? "登录你的云资源工作空间。"
              : "输入管理员提供的邀请码即可创建账户。"}
          </p>
          <Stack spacing={3} sx={{ mt: 4 }}>
            <LoadError error={error} />
            {notice && <Alert severity="success">{notice}</Alert>}
            <TextField
              label="邮箱"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="密码"
              type="password"
              required
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              helperText={mode === "register" ? "至少 12 位" : undefined}
            />
            {mode === "register" && (
              <>
                <TextField
                  label="确认密码"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                />
                <TextField
                  label="邀请码"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                />
              </>
            )}
            <Button
              type="submit"
              size="large"
              variant="contained"
              disabled={busy}
              endIcon={
                busy ? <CircularProgress size={18} /> : <ArrowRight size={18} />
              }
            >
              {mode === "login" ? "进入工作空间" : "创建账户"}
            </Button>
          </Stack>
          <p className="login-help">
            {mode === "login"
              ? registrationOpen
                ? "有邀请码？"
                : "注册当前已关闭。"
              : "注册需要有效的邀请码。"}
            {mode === "login" && registrationOpen && (
              <Button
                size="small"
                onClick={() => {
                  setMode("register");
                  setError("");
                  setNotice("");
                }}
              >
                使用邀请码注册
              </Button>
            )}
            {mode === "register" && (
              <Button
                size="small"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
              >
                返回登录
              </Button>
            )}
          </p>
        </form>
      </section>
    </div>
  );
}

interface PageProps {
  navigate: (page: Page, params?: Record<string, string>) => void;
  notify: (message: string) => void;
  session: Session;
  revision: number;
}
function OverviewPage({ navigate, revision }: PageProps) {
  const { data, error, loading } = useLoad(
    () => api<Overview>("/overview"),
    [revision],
  );
  const stats = [
    {
      label: "已接入账户",
      value: data?.accounts,
      icon: Cloud,
      foot: `${data?.enabled ?? 0} 个可用订阅`,
      page: "accounts",
    },
    {
      label: "虚拟机",
      value: data?.machines,
      icon: Server,
      foot: "全部计算资源",
      page: "machines",
    },
    {
      label: "正在运行",
      value: data?.running,
      icon: Zap,
      foot: "最近同步的运行状态",
      page: "machines",
    },
    {
      label: "覆盖区域",
      value: data?.regions,
      icon: Activity,
      foot: "资源部署区域",
      page: "resources",
    },
  ];
  return (
    <>
      <Heading
        eyebrow="WORKSPACE OVERVIEW"
        title="一切，尽在掌握。"
        description="你的云资源概览。今天，也让管理更简单一点。"
        action={
          <Button
            variant="contained"
            startIcon={<Plus size={18} />}
            onClick={() => navigate("create")}
          >
            创建虚拟机
          </Button>
        }
      />
      <LoadError error={error} />
      {loading && <LinearProgress />}
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <Paper
            className="stat-card"
            key={stat.label}
            onClick={() => navigate(stat.page as Page)}
          >
            <div className="stat-top">
              <span>{stat.label}</span>
              <div className={`stat-icon tone-${index}`}>
                <stat.icon size={21} />
              </div>
            </div>
            <strong>{stat.value ?? "—"}</strong>
            <div className="stat-foot">
              {index === 0 && <span className="small-dot" />}
              {stat.foot}
              <ArrowUpRight size={16} />
            </div>
          </Paper>
        ))}
      </div>
      <section className="welcome-banner">
        <div>
          <div className="eyebrow">LESS FRICTION. MORE POSSIBILITY.</div>
          <h2>连接你的下一个可能。</h2>
          <p>
            接入 Azure 账户，在一个地方管理订阅、计算和网络。
            <br />
            所有云操作可追踪，资源状态一目了然。
          </p>
          <Button
            variant="contained"
            onClick={() => navigate("accounts")}
            endIcon={<ArrowRight size={17} />}
          >
            管理云账户
          </Button>
          <Button onClick={() => navigate("quota")}>查看资源配额</Button>
        </div>
        <div className="banner-illustration" aria-hidden="true">
          <div className="illustration-glow" />
          <div className="illustration-card card-back">
            <Cloud size={32} />
            <span>AZURE CLOUD</span>
          </div>
          <div className="illustration-card card-front">
            <div>
              <Server size={28} />
              <span className="small-dot" />
            </div>
            <span>Connected to possibility</span>
            <div className="illustration-bars">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
          </div>
          <div className="illustration-check">
            <Check size={24} />
          </div>
        </div>
      </section>
      <div className="overview-bottom">
        <Panel
          title="最近的虚拟机"
          action={
            <Button
              size="small"
              onClick={() => navigate("machines")}
              endIcon={<ChevronRight size={16} />}
            >
              查看全部
            </Button>
          }
        >
          {data?.recentMachines.length ? (
            data.recentMachines.map((vm) => (
              <div className="resource-line" key={vm.id}>
                <div className="resource-icon">
                  <Server size={20} />
                </div>
                <div className="resource-line-main">
                  <b>{vm.name}</b>
                  <span>
                    {vm.location} · {vm.size.replace("Standard_", "")}
                  </span>
                </div>
                <Status value={vm.powerState} />
              </div>
            ))
          ) : (
            <Empty
              title="你的第一台虚拟机，从这里开始"
              action={
                <Button onClick={() => navigate("accounts")}>
                  接入账户 <ArrowRight size={16} />
                </Button>
              }
            />
          )}
        </Panel>
        <Panel
          title="最近活动"
          action={
            <IconButton aria-label="查看任务" onClick={() => navigate("tasks")}>
              <MoreHorizontal size={20} />
            </IconButton>
          }
        >
          {data?.tasks.length ? (
            data.tasks.map((task) => (
              <div className="activity-line" key={task.id}>
                <div className={`activity-dot ${task.status}`} />
                <div>
                  <b>{task.kind}</b>
                  <p>{task.target}</p>
                  <small>{date(task.createdAt)}</small>
                </div>
                <Status value={task.status} />
              </div>
            ))
          ) : (
            <Empty
              title="一切准备就绪"
              description="同步和管理任务会记录在这里。"
            />
          )}
        </Panel>
      </div>
    </>
  );
}

const azureServicePrincipalCommand =
  "az ad sp create-for-rbac --role contributor --years 99 --scopes /subscriptions/$(az account list --query [].id -o tsv)";

function AccountsPage({ notify, revision }: PageProps) {
  const { data, error, loading, reload } = useLoad(
    () => api<Account[]>("/accounts"),
    [revision],
  );
  const [open, setOpen] = useState(false),
    [json, setJson] = useState(""),
    [label, setLabel] = useState(""),
    [subscriptionId, setSubscriptionId] = useState(""),
    [formError, setFormError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState("");
  const [edit, setEdit] = useState<Account | null>(null),
    [secret, setSecret] = useState(""),
    [remove, setRemove] = useState<Account | null>(null),
    [confirmation, setConfirmation] = useState("");
  async function save() {
    setBusy(true);
    setFormError("");
    try {
      if (edit)
        await api(`/accounts/${edit.id}`, "PUT", {
          label,
          password: secret || undefined,
        });
      else {
        let credentials: Json;
        try {
          credentials = JSON.parse(json);
        } catch {
          throw new Error("JSON 格式不正确，请粘贴完整的服务主体 JSON");
        }
        await api("/accounts", "POST", {
          label: label || credentials.displayName || "Azure 账户",
          credentials,
          subscriptionId:
            subscriptionId ||
            credentials.subscriptionId ||
            credentials.subscription_id ||
            undefined,
        });
      }
      setOpen(false);
      setJson("");
      setSecret("");
      notify(edit ? "账户已更新" : "账户已接入。点击同步读取资源。");
      await reload();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function sync(account: Account) {
    try {
      await api(`/accounts/${account.id}/sync`, "POST");
      notify("同步任务已加入队列，可在任务中心查看进度");
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <>
      <Heading
        eyebrow="CONNECTED ACCOUNTS"
        title="云账户"
        description="连接订阅，掌握你的云资源。凭据经加密保存于本地。"
        action={
          <Button
            variant="contained"
            startIcon={<Plus size={18} />}
            onClick={() => {
              setEdit(null);
              setLabel("");
              setFormError("");
              setOpen(true);
            }}
          >
            接入账户
          </Button>
        }
      />
      <LoadError error={error} />
      <div className="filter-bar">
        <TextField
          placeholder="搜索账户名称或订阅"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={18} />
                </InputAdornment>
              ),
            },
          }}
        />
        <Chip label={`${data?.length ?? 0} 个账户`} variant="outlined" />
        <Tooltip title="刷新本地列表">
          <IconButton onClick={reload}>
            <RefreshCw size={18} />
          </IconButton>
        </Tooltip>
      </div>
      {loading && <LinearProgress />}
      <div className="account-grid">
        {data
          ?.filter((account) =>
            `${account.label} ${account.subscriptionName}`
              .toLowerCase()
              .includes(search.toLowerCase()),
          )
          .map((account) => (
            <Paper className="account-card" key={account.id}>
              <div className="account-card-top">
                <div className="azure-symbol">
                  <Cloud size={28} />
                </div>
                <Status value={account.state} />
              </div>
              <h2>{account.label}</h2>
              <p className="muted">{account.subscriptionName}</p>
              <div className="account-id">
                {account.subscriptionId}
                <Tooltip title="复制订阅 ID">
                  <IconButton
                    size="small"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(account.subscriptionId)
                        .then(() => notify("已复制订阅 ID"))
                        .catch(() => notify("复制失败"));
                    }}
                  >
                    <Copy size={14} />
                  </IconButton>
                </Tooltip>
              </div>
              <Divider sx={{ my: 2 }} />
              <BillingCard accountId={account.id} />
              <div className="account-meta">
                <span>最近同步</span>
                <span>{date(account.lastSync)}</span>
              </div>
              {account.error && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  {account.error}
                </Alert>
              )}
              <div className="account-actions">
                <Button
                  variant="tonal"
                  startIcon={<RefreshCw size={16} />}
                  onClick={() => sync(account)}
                >
                  同步资源
                </Button>
                <Button
                  onClick={() => {
                    setEdit(account);
                    setLabel(account.label);
                    setSecret("");
                    setFormError("");
                    setOpen(true);
                  }}
                >
                  编辑
                </Button>
                <Tooltip title="移除本地账户">
                  <IconButton
                    size="small"
                    onClick={() => {
                      setRemove(account);
                      setConfirmation("");
                    }}
                  >
                    <Trash2 size={17} />
                  </IconButton>
                </Tooltip>
              </div>
            </Paper>
          ))}
      </div>
      {data?.length === 0 && (
        <Empty
          title="连接你的第一个 Azure 账户"
          description="准备好 Azure CLI 的服务主体 JSON，即可开始。"
          action={
            <Button variant="outlined" onClick={() => setOpen(true)}>
              接入账户
            </Button>
          }
        />
      )}
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>{edit ? "编辑账户" : "接入 Azure 账户"}</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <LoadError error={formError} />
            <TextField
              label="账户名称"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              helperText="留空使用 JSON 中的 displayName"
            />
            {edit ? (
              <TextField
                type="password"
                label="新客户端密钥"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                helperText="留空保留原密钥；更新前会验证新密钥"
              />
            ) : (
              <>
                <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
                  <Stack spacing={1}>
                    <Typography variant="subtitle2">
                      获取服务主体 JSON
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      在{" "}
                      <a
                        href="https://shell.azure.com/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Azure Cloud Shell
                      </a>{" "}
                      选择 Bash，运行下方命令。
                    </Typography>
                    <Typography
                      component="pre"
                      variant="body2"
                      data-testid="azure-service-principal-command"
                      sx={{
                        m: 0,
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: "action.hover",
                        fontFamily: "monospace",
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {azureServicePrincipalCommand}
                    </Typography>
                    <Button
                      size="small"
                      sx={{ alignSelf: "flex-start" }}
                      startIcon={<Copy size={16} />}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            azureServicePrincipalCommand,
                          );
                          notify("命令已复制");
                        } catch {
                          notify("无法自动复制，请手动选中命令复制");
                        }
                      }}
                    >
                      复制命令
                    </Button>
                    <Typography variant="body2" color="text.secondary">
                      运行前请确认 Contributor
                      权限和订阅范围；密钥有效期受租户策略限制。输出 JSON
                      含客户端密钥，请只粘贴到下方，不要分享。
                    </Typography>
                  </Stack>
                </Paper>
                <TextField
                  label="服务主体 JSON"
                  multiline
                  minRows={7}
                  value={json}
                  onChange={(e) => setJson(e.target.value)}
                  placeholder={
                    '{\n  "appId": "…",\n  "password": "…",\n  "tenant": "…"\n}'
                  }
                />
                <TextField
                  label="订阅 ID（选填）"
                  value={subscriptionId}
                  onChange={(e) => setSubscriptionId(e.target.value)}
                  helperText="默认选择第一个 Enabled 订阅"
                />
                <Alert severity="info">
                  接入只验证身份并读取订阅，不自动创建资源。应用需要订阅范围的
                  Reader（只读）或 Contributor（管理）角色。
                </Alert>
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            取消
          </Button>
          <Button variant="contained" disabled={busy} onClick={save}>
            {busy ? "验证中…" : "保存账户"}
          </Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={!!remove}
        title="移除本地账户"
        description="移除面板中的账户及缓存。Azure 云端资源仍然保留。"
        target={remove?.label ?? ""}
        value={confirmation}
        onChange={setConfirmation}
        onClose={() => setRemove(null)}
        onConfirm={async () => {
          try {
            await api(`/accounts/${remove!.id}`, "DELETE", { confirmation });
            setRemove(null);
            await reload();
            notify("已移除本地账户");
          } catch (e) {
            notify((e as Error).message);
          }
        }}
      />
    </>
  );
}

function ConfirmDialog({
  open,
  title,
  description,
  target,
  value,
  onChange,
  onClose,
  onConfirm,
  children,
  disabled,
}: {
  open: boolean;
  title: string;
  description: string;
  target: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  children?: React.ReactNode;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ pt: 1 }}>
          <Alert severity="warning">{description}</Alert>
          {children}
          <TextField
            label={`输入「${target}」确认`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="off"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          取消
        </Button>
        <Button
          color="error"
          variant="contained"
          disabled={disabled || busy || value !== target}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "提交中…" : "确认执行"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function MachinesPage({ notify, navigate, session, revision }: PageProps) {
  const { data, error, loading, reload } = useLoad(
    () => api<VirtualMachine[]>("/machines"),
    [revision],
  );
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState<VirtualMachine | null>(null),
    [action, setAction] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [size, setSize] = useState(""),
    [disk, setDisk] = useState(64),
    [forceDelete, setForceDelete] = useState(false),
    [details, setDetails] = useState<VirtualMachine | null>(null);
  const [cleanup, setCleanup] = useState<VmCleanupChoice>({
    loading: true,
    cleanup: false,
    confirmed: false,
  });
  const [ipReplacement, setIpReplacement] = useState<IpReplacementChoice>({
    loading: true,
    deleteOld: true,
  });
  const operation = useInlineTask((task) => {
    reload();
    if (task.status === "succeeded") notify(task.progress);
  });
  const requestedMachine = useMemo(() => {
    const params = new URLSearchParams(location.hash.split("?")[1] ?? "");
    return {
      accountId: params.get("account"),
      name: params.get("name"),
      group: params.get("group"),
    };
  }, []);
  const openedRequestedMachine = useRef(false);
  useEffect(() => {
    if (
      openedRequestedMachine.current ||
      !data ||
      !requestedMachine.accountId ||
      !requestedMachine.name ||
      !requestedMachine.group
    )
      return;
    // Resolve only within the submitted account and resource group. Different
    // subscriptions may contain VMs with the same name.
    const vm = data.find(
      (item) =>
        item.accountId === requestedMachine.accountId &&
        item.name.toLowerCase() === requestedMachine.name!.toLowerCase() &&
        item.resourceGroup.toLowerCase() ===
          requestedMachine.group!.toLowerCase(),
    );
    if (vm) {
      openedRequestedMachine.current = true;
      setDetails(vm);
    } else notify("创建已完成，但列表中尚未找到对应虚拟机，请刷新资源列表");
  }, [data, requestedMachine, notify]);
  const actionNames: Record<string, string> = {
    start: "启动虚拟机",
    powerOff: "关机（保留计算分配）",
    deallocate: "停止并释放计算资源",
    restart: "重启虚拟机",
    resize: "调整规格",
    disk: "扩容系统盘",
    replaceIp: "更换公网 IP",
    delete: "删除虚拟机",
  };
  const descriptions: Record<string, string> = {
    start: "启动后将按 Azure 价格继续计费。",
    powerOff: "关机仍保留计算资源分配，可能继续产生计算费用。",
    deallocate: "虚拟机将中断服务并释放计算资源。磁盘和公网 IP 仍计费。",
    restart: "重启会暂时中断此虚拟机的服务。",
    resize: "变更规格可能重启虚拟机，并改变计费。",
    disk: "请先停止并释放虚拟机。系统盘只能扩容，扩容后需在操作系统内扩展分区。",
    replaceIp:
      "更换公网 IP 会断开现有 SSH/RDP 和业务连接。先创建新地址并切换，确认关联成功后按选择清理旧地址；虚拟机及磁盘不重建。请不要并发修改网卡。",
    delete:
      "删除虚拟机前会检查附属资源。面板独立资源组可核对清单后一并清理，避免磁盘和公网 IP 残留计费。",
  };
  return (
    <>
      <Heading
        eyebrow="COMPUTE RESOURCES"
        title="虚拟机"
        description="计算资源、运行状态和网络地址，一目了然。"
        action={
          <Button
            variant="contained"
            startIcon={<Plus size={18} />}
            onClick={() => navigate("create")}
          >
            创建虚拟机
          </Button>
        }
      />
      <LoadError error={error} />
      <div className="filter-bar">
        <TextField
          placeholder="搜索名称、区域或 IP"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={18} />
                </InputAdornment>
              ),
            },
          }}
        />
        <Chip label={`${data?.length ?? 0} 台虚拟机`} variant="outlined" />
        <IconButton aria-label="刷新本地列表" onClick={reload}>
          <RefreshCw size={18} />
        </IconButton>
      </div>
      <InlineTask
        job={operation.job}
        task={operation.task}
        error={operation.error}
      />
      {loading && <LinearProgress />}
      <TableContainer component={Paper} className="data-table">
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>虚拟机</TableCell>
              <TableCell>状态</TableCell>
              <TableCell>规格 / 区域</TableCell>
              <TableCell>公网地址</TableCell>
              <TableCell>归属账户</TableCell>
              <TableCell align="right">操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data
              ?.filter((vm) =>
                `${vm.name} ${vm.location} ${vm.publicIps.join(" ")}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((vm) => (
                <TableRow hover key={vm.id}>
                  <TableCell>
                    <Button
                      className="vm-name"
                      onClick={() => setDetails(vm)}
                      startIcon={<Server size={18} />}
                    >
                      {vm.name}
                    </Button>
                    <small className="table-sub">
                      {vm.os} · {vm.diskSize || "—"} GiB 系统盘
                    </small>
                  </TableCell>
                  <TableCell>
                    <Status value={vm.powerState} />
                    {vm.provisioningState.toLowerCase() === "failed" && (
                      <small className="table-sub">
                        <Status value="failed" />
                      </small>
                    )}
                  </TableCell>
                  <TableCell>
                    {vm.size.replace("Standard_", "")}
                    <small className="table-sub">{vm.location}</small>
                  </TableCell>
                  <TableCell>
                    <span className="mono">
                      {vm.publicIps.join("\n") || "无公网 IP"}
                    </span>
                  </TableCell>
                  <TableCell>{vm.accountLabel}</TableCell>
                  <TableCell align="right">
                    <TextField
                      select
                      size="small"
                      label="管理"
                      value=""
                      sx={{ width: 110 }}
                      onChange={(e) => {
                        setSelected(vm);
                        setAction(e.target.value);
                        setConfirmation("");
                        setForceDelete(false);
                        setIpReplacement({ loading: true, deleteOld: true });
                        setCleanup({
                          loading: true,
                          cleanup: false,
                          confirmed: false,
                        });
                        setSize(vm.size);
                        setDisk(vm.diskSize + 32);
                      }}
                    >
                      {Object.entries(actionNames).map(([value, label]) => (
                        <MenuItem
                          key={value}
                          value={value}
                          disabled={!session.writesEnabled || operation.running}
                        >
                          {label}
                        </MenuItem>
                      ))}
                    </TextField>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
        {data?.length === 0 && (
          <Empty
            title="暂无已同步的虚拟机"
            description="进入云账户页面，点击同步资源，读取已有虚拟机。"
            action={
              <Button onClick={() => navigate("accounts")}>前往云账户</Button>
            }
          />
        )}
      </TableContainer>
      <p className="page-note">
        显示最近一次同步的缓存。云端状态变化后，请在账户页手动同步。
      </p>
      <ConfirmDialog
        open={!!selected}
        title={actionNames[action] ?? ""}
        description={descriptions[action] ?? ""}
        target={selected?.name ?? ""}
        value={confirmation}
        onChange={setConfirmation}
        onClose={() => setSelected(null)}
        disabled={
          !session.writesEnabled ||
          operation.running ||
          (action === "replaceIp" &&
            (ipReplacement.loading || !ipReplacement.option)) ||
          (action === "delete" &&
            (cleanup.loading || (cleanup.cleanup && !cleanup.confirmed)))
        }
        onConfirm={async () => {
          try {
            const result = await api<{ taskId: string }>(
              `/machines/${selected!.id}/action`,
              "POST",
              {
                action,
                confirmation,
                ...(action === "delete"
                  ? {
                      force: forceDelete,
                      cleanup: cleanup.cleanup,
                      cleanupConfirmed: cleanup.confirmed,
                      ...(cleanup.cleanup
                        ? { fingerprint: cleanup.preview!.group!.fingerprint }
                        : {}),
                    }
                  : {}),
                ...(action === "resize" ? { size } : {}),
                ...(action === "disk" ? { diskSize: disk } : {}),
                ...(action === "replaceIp"
                  ? {
                      publicIpId: ipReplacement.option!.id,
                      fingerprint: ipReplacement.option!.fingerprint,
                      deleteOldIp: ipReplacement.deleteOld,
                    }
                  : {}),
              },
            );
            operation.start({
              id: result.taskId,
              accountId: selected!.accountId,
              target: selected!.name,
              kind:
                cleanup.cleanup && action === "delete"
                  ? "删除虚拟机及附属资源"
                  : forceDelete
                    ? "强制删除虚拟机"
                    : actionNames[action],
            });
            setSelected(null);
            notify("操作已加入后台任务队列");
          } catch (e) {
            notify((e as Error).message);
          }
        }}
      >
        {action === "replaceIp" && selected && (
          <IpReplacementOptions
            vmId={selected.id}
            value={ipReplacement}
            onChange={setIpReplacement}
          />
        )}
        {action === "delete" && (
          <>
            {selected && (
              <VmCleanupOptions
                vm={selected}
                value={cleanup}
                onChange={setCleanup}
              />
            )}
            <FormControlLabel
              control={
                <Checkbox
                  checked={forceDelete}
                  onChange={(_, value) => setForceDelete(value)}
                />
              }
              label="强制删除（适用于创建失败或普通删除失败的虚拟机）"
            />
            {forceDelete && (
              <Alert severity="error">
                强制删除将跳过正常关机及部分清理步骤。仅在不需要恢复磁盘数据时使用，不会绕过
                Azure 权限或资源锁。清理范围以上方确认的清单为准。
              </Alert>
            )}
          </>
        )}
        {action === "resize" && (
          <TextField
            label="新规格"
            value={size}
            onChange={(e) => setSize(e.target.value)}
            helperText="例如 Standard_B2s；可在创建页面查看可用规格"
          />
        )}
        {action === "disk" && (
          <TextField
            label="新容量（GiB）"
            type="number"
            value={disk}
            onChange={(e) => setDisk(Number(e.target.value))}
          />
        )}
      </ConfirmDialog>
      {details && (
        <MachineDetails vm={details} onClose={() => setDetails(null)} />
      )}
    </>
  );
}
function MachineDetails({
  vm,
  onClose,
}: {
  vm: VirtualMachine;
  onClose: () => void;
}) {
  const [metrics, setMetrics] = useState<MetricPoint[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
        >
          {vm.name}
          <IconButton aria-label="关闭详情" onClick={onClose}>
            <X />
          </IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <div className="details-grid">
          {[
            ["运行状态", stateLabel[vm.powerState] ?? vm.powerState],
            ["规格", vm.size],
            ["区域", vm.location],
            ["资源组", vm.resourceGroup],
            ["私网 IP", vm.privateIps.join(", ")],
            ["公网 IP", vm.publicIps.join(", ")],
            ["最近同步", date(vm.syncedAt)],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{value || "—"}</b>
            </div>
          ))}
        </div>
        <Divider sx={{ my: 3 }} />
        <div className="panel-heading">
          <h2>最近 24 小时 · CPU 使用率</h2>
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                setMetrics(await api(`/machines/${vm.id}/metrics`));
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            startIcon={<Activity size={16} />}
          >
            {busy ? "读取中…" : "加载监控"}
          </Button>
        </div>
        <LoadError error={error} />
        {metrics ? (
          <>
            <Suspense fallback={<LinearProgress />}>
              <MetricsChart metrics={metrics} />
            </Suspense>
            <p className="muted">
              入站{" "}
              {(
                metrics.reduce(
                  (sum, point) => sum + (point.networkIn ?? 0),
                  0,
                ) / 1e9
              ).toFixed(3)}{" "}
              GB · 出站{" "}
              {(
                metrics.reduce(
                  (sum, point) => sum + (point.networkOut ?? 0),
                  0,
                ) / 1e9
              ).toFixed(3)}{" "}
              GB。空值表示 Azure 未返回采样。
            </p>
          </>
        ) : (
          <Empty
            title="按需读取监控"
            description="点击加载监控读取一次，结果缓存 5 分钟。"
          />
        )}
        <Button
          component="a"
          href={`https://portal.azure.com/#resource${vm.resourceId}`}
          target="_blank"
          rel="noreferrer"
          endIcon={<ExternalLink size={15} />}
        >
          在 Azure Portal 中打开
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function CreatePage({ session, notify, navigate }: PageProps) {
  const { data: accounts } = useLoad(() => api<Account[]>("/accounts"), []);
  const [accountId, setAccountId] = useState(""),
    [skus, setSkus] = useState<Sku[]>([]),
    [locations, setLocations] = useState<Location[]>([]),
    [images, setImages] = useState<ImageOption[]>(fallbackImages),
    [locationsError, setLocationsError] = useState(""),
    [imagesError, setImagesError] = useState(""),
    [loadingLocations, setLoadingLocations] = useState(false),
    [loadingImages, setLoadingImages] = useState(false),
    [loadingSkus, setLoadingSkus] = useState(false),
    [regionReload, setRegionReload] = useState(0),
    [imageReload, setImageReload] = useState(0),
    [presets, setPresets] = useState<VmPreset[]>([]),
    [presetId, setPresetId] = useState(""),
    [saveOpen, setSaveOpen] = useState(false),
    [presetSaveId, setPresetSaveId] = useState<string | null>(null),
    [presetName, setPresetName] = useState(""),
    [presetDefault, setPresetDefault] = useState(false),
    [presetBusy, setPresetBusy] = useState(false),
    [presetError, setPresetError] = useState(""),
    [error, setError] = useState("");
  const [form, setForm] = useState<CreateVm>({
    name: "",
    location: "",
    size: "Standard_B1s",
    image: fallbackImages[0],
    diskSize: 30,
    username: "azureuser",
    authentication: "ssh",
    sshKey: "",
    password: "",
    publicIpv4: true,
    ipv6: false,
    customData: "",
    confirmation: "",
  });
  const busy = loadingLocations || loadingImages || loadingSkus;
  const operation = useInlineTask((task, job) => {
    if (task.status !== "succeeded") return;
    notify("虚拟机创建完成，已进入管理页面");
    navigate("machines", {
      account: job.accountId,
      name: job.target,
      group: `${job.target}-azpanel`,
    });
  });
  const field = <K extends keyof CreateVm>(key: K, value: CreateVm[K]) =>
    setForm((old) => ({ ...old, [key]: value }));
  const imageValue = (option: {
    publisher: string;
    offer: string;
    sku: string;
  }) => `${option.publisher}|${option.offer}|${option.sku}`;
  const windows = looksLikeWindows(form.image);
  const networkMode = !form.publicIpv4 ? "ipv6" : form.ipv6 ? "dual" : "ipv4";
  const applyPreset = (preset: VmPreset) => {
    setForm((old) => ({
      ...old,
      ...preset.settings,
      // Presets saved before public-IPv6-only support always created public IPv4.
      publicIpv4: preset.settings.publicIpv4 ?? true,
    }));
    setPresetId(preset.id);
  };
  // Presets are personal saved settings so the wizard does not need re-typing.
  useEffect(() => {
    api<VmPreset[]>("/presets")
      .then((list) => {
        setPresets(list);
        const preferred = list.find((preset) => preset.isDefault);
        if (preferred) applyPreset(preferred);
      })
      .catch(() => undefined);
  }, []);
  async function savePresetDialog() {
    const input = {
      name: presetName.trim(),
      isDefault: presetDefault,
      settings: {
        location: form.location,
        size: form.size,
        image: form.image,
        diskSize: form.diskSize,
        username: form.username,
        authentication: form.authentication,
        sshKey: form.sshKey,
        password: form.password,
        publicIpv4: form.publicIpv4,
        ipv6: form.ipv6,
        customData: form.customData,
      },
    };
    setPresetBusy(true);
    setPresetError("");
    try {
      const existing = presets.find((preset) => preset.id === presetSaveId);
      if (presetSaveId && !existing)
        throw new Error("待更新的预设已不存在，请关闭弹窗后重新选择");
      const saved = existing
        ? await api<VmPreset>(`/presets/${existing.id}`, "PUT", input)
        : await api<VmPreset>("/presets", "POST", input);
      setPresets((list) =>
        [
          ...list
            .filter((preset) => preset.id !== saved.id)
            .map((preset) =>
              saved.isDefault ? { ...preset, isDefault: false } : preset,
            ),
          saved,
        ].sort(
          (a, b) =>
            Number(b.isDefault) - Number(a.isDefault) ||
            b.updatedAt - a.updatedAt,
        ),
      );
      setPresetId(saved.id);
      setSaveOpen(false);
      notify(existing ? "预设已更新" : "预设已保存");
    } catch (e) {
      setPresetError((e as Error).message);
    } finally {
      setPresetBusy(false);
    }
  }
  async function removePreset() {
    if (!presetId) return;
    try {
      await api(`/presets/${presetId}`, "DELETE");
      setPresets((list) => list.filter((preset) => preset.id !== presetId));
      setPresetId("");
      notify("预设已删除");
    } catch (e) {
      notify((e as Error).message);
    }
  }
  useEffect(() => {
    if (!accountId && accounts?.length)
      setAccountId(
        accounts.find((account) => account.state === "Enabled")?.id ?? "",
      );
  }, [accounts]);
  // Regions come from the subscription itself instead of a hard-coded list.
  useEffect(() => {
    if (!accountId) return;
    let current = true;
    setLoadingLocations(true);
    setLocationsError("");
    setLocations([]);
    api<Location[]>(
      `/accounts/${accountId}/vm-locations${regionReload ? "?refresh=true" : ""}`,
    )
      .then((list) => {
        if (!current) return;
        setLocations(list);
        setForm((current) => ({
          ...current,
          location: list.some((region) => region.name === current.location)
            ? current.location
            : (list[0]?.name ?? ""),
        }));
      })
      .catch((e) => current && setLocationsError((e as Error).message))
      .finally(() => current && setLoadingLocations(false));
    return () => {
      current = false;
    };
  }, [accountId, regionReload]);
  // Images are discovered live per region (server caches them 24h).
  useEffect(() => {
    if (
      !accountId ||
      !locations.some((region) => region.name === form.location)
    ) {
      setLoadingImages(false);
      return;
    }
    let current = true;
    setLoadingImages(true);
    setImagesError("");
    setImages([]);
    api<ImageOption[]>(
      `/accounts/${accountId}/images?region=${encodeURIComponent(form.location)}`,
    )
      .then((list) => {
        if (!current) return;
        setImages(list);
        if (!list.length) {
          setImagesError("此区域未返回可用镜像，请选择其他实体区域或重试");
          return;
        }
        setForm((current) => {
          const chosen =
            list.find(
              (option) => imageValue(option) === imageValue(current.image),
            ) ?? list[0];
          return {
            ...current,
            image: chosen,
            authentication: looksLikeWindows(chosen)
              ? "password"
              : current.authentication,
          };
        });
      })
      .catch((e) => current && setImagesError((e as Error).message))
      .finally(() => current && setLoadingImages(false));
    return () => {
      current = false;
    };
  }, [accountId, form.location, locations, imageReload]);
  // Switching region or account invalidates previously loaded sizes.
  useEffect(() => {
    setSkus([]);
  }, [accountId, form.location]);
  async function loadSkus() {
    setLoadingSkus(true);
    setError("");
    try {
      setSkus(
        await api(
          `/accounts/${accountId}/skus?region=${encodeURIComponent(form.location)}`,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingSkus(false);
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (operation.running || busy) return;
    setError("");
    setLoadingSkus(true);
    try {
      const result = await api<{ taskId: string }>(
        `/accounts/${accountId}/machines`,
        "POST",
        form,
      );
      operation.start({
        id: result.taskId,
        accountId,
        kind: "创建虚拟机",
        target: form.name,
      });
      notify("创建已提交，进度将在当前页面更新");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingSkus(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="NEW COMPUTE RESOURCE"
        title="创建虚拟机"
        description="选择配置，连接你的下一台云服务器。"
      />
      <InlineTask
        job={operation.job}
        task={operation.task}
        error={operation.error}
      />
      <form onSubmit={submit}>
        <LoadError error={error} />
        <Paper className="preset-bar">
          <BookmarkPlus size={19} />
          <TextField
            select
            size="small"
            label="预设配置"
            value={presetId}
            sx={{ minWidth: 220 }}
            onChange={(e) => {
              const preset = presets.find((item) => item.id === e.target.value);
              if (preset) applyPreset(preset);
              else setPresetId("");
            }}
          >
            <MenuItem value="">
              <em>不使用预设</em>
            </MenuItem>
            {presets.map((preset) => (
              <MenuItem key={preset.id} value={preset.id}>
                {preset.name}
                {preset.isDefault ? "（默认）" : ""}
              </MenuItem>
            ))}
          </TextField>
          <Button
            startIcon={<Save size={16} />}
            onClick={() => {
              setPresetSaveId(null);
              setPresetName("");
              setPresetDefault(false);
              setPresetError("");
              setSaveOpen(true);
            }}
          >
            保存为新预设
          </Button>
          <Button
            startIcon={<Pencil size={16} />}
            disabled={!presetId}
            onClick={() => {
              const current = presets.find((item) => item.id === presetId);
              if (!current) return;
              setPresetSaveId(current.id);
              setPresetName(current.name);
              setPresetDefault(current.isDefault);
              setPresetError("");
              setSaveOpen(true);
            }}
          >
            更新当前预设
          </Button>
          <Button
            color="error"
            startIcon={<Trash2 size={16} />}
            disabled={!presetId}
            onClick={removePreset}
          >
            删除
          </Button>
          <span className="preset-hint">
            可保存多个预设；另存为新预设不会覆盖当前预设，仅一个可设为默认。
          </span>
        </Paper>
        {!session.writesEnabled && (
          <Alert severity="info" sx={{ mb: 3 }}>
            当前为只读模式。可以准备配置、查询规格；创建需由管理员启用云端写操作。
          </Alert>
        )}
        <div className="create-layout">
          <div>
            <Panel title="01 · 基本信息">
              <div className="form-grid">
                <TextField
                  label="归属账户"
                  select
                  value={accountId}
                  onChange={(e) => {
                    setAccountId(e.target.value);
                    setSkus([]);
                  }}
                >
                  <MenuItem value="" disabled>
                    请选择账户
                  </MenuItem>
                  {accounts
                    ?.filter((account) => account.state === "Enabled")
                    .map((account) => (
                      <MenuItem key={account.id} value={account.id}>
                        {account.label}
                      </MenuItem>
                    ))}
                </TextField>
                <TextField
                  label="虚拟机名称"
                  required
                  value={form.name}
                  onChange={(e) => field("name", e.target.value)}
                  helperText="以字母开头，可使用字母、数字和连字符"
                />
                <div>
                  <RegionSelect
                    regions={locations}
                    value={form.location}
                    onChange={(value) => field("location", value)}
                    loading={loadingLocations}
                    error={locationsError}
                    helperText="已筛选 VM、托管磁盘及网络支持区域；仍需满足订阅准入、规格和配额要求"
                  />
                  <Button
                    disabled={!accountId || loadingLocations}
                    onClick={() => setRegionReload((value) => value + 1)}
                  >
                    重新加载区域
                  </Button>
                </div>
                <div>
                  <TextField
                    select
                    label="系统镜像"
                    value={
                      images.some(
                        (item) => imageValue(item) === imageValue(form.image),
                      )
                        ? imageValue(form.image)
                        : ""
                    }
                    disabled={loadingImages || !images.length}
                    error={!!imagesError}
                    onChange={(e) => {
                      const option = images.find(
                        (item) => imageValue(item) === e.target.value,
                      );
                      if (!option) return;
                      field("image", option);
                      if (looksLikeWindows(option))
                        field("authentication", "password");
                    }}
                    helperText={
                      imagesError ||
                      (loadingImages
                        ? "正在从 Azure 读取该区域镜像…"
                        : "来自 Azure 的镜像目录，结果缓存 24 小时")
                    }
                  >
                    <MenuItem value="" disabled>
                      请选择镜像
                    </MenuItem>
                    {images.map((option) => (
                      <MenuItem
                        key={imageValue(option)}
                        value={imageValue(option)}
                      >
                        {option.label} · {option.osType}
                      </MenuItem>
                    ))}
                  </TextField>
                  {imagesError && (
                    <Button
                      onClick={() => setImageReload((value) => value + 1)}
                      disabled={loadingImages}
                    >
                      重新加载镜像
                    </Button>
                  )}
                </div>
              </div>
            </Panel>
            <Panel
              title="02 · 计算与存储"
              action={
                <Button
                  disabled={
                    !accountId ||
                    busy ||
                    !locations.some((region) => region.name === form.location)
                  }
                  size="small"
                  onClick={loadSkus}
                  startIcon={<RefreshCw size={15} />}
                >
                  加载可用规格
                </Button>
              }
            >
              <div className="form-grid">
                {skus.length ? (
                  <TextField
                    label="虚拟机规格"
                    select
                    value={
                      skus.some(
                        (sku) =>
                          sku.name === form.size &&
                          !sku.restricted &&
                          sku.architecture.toLowerCase() !== "arm64",
                      )
                        ? form.size
                        : ""
                    }
                    onChange={(e) => field("size", e.target.value)}
                  >
                    {skus
                      .filter(
                        (sku) =>
                          !sku.restricted &&
                          sku.architecture.toLowerCase() !== "arm64",
                      )
                      .map((sku) => (
                        <MenuItem key={sku.name} value={sku.name}>
                          {sku.name.replace("Standard_", "")} · {sku.cpus} vCPU
                          / {sku.memory} GiB
                        </MenuItem>
                      ))}
                  </TextField>
                ) : (
                  <TextField
                    label="虚拟机规格"
                    value={form.size}
                    onChange={(e) => field("size", e.target.value)}
                    helperText="点击加载以查询该订阅的实时可用规格"
                  />
                )}
                <TextField
                  type="number"
                  label="系统盘大小（GiB）"
                  value={form.diskSize}
                  onChange={(e) => field("diskSize", Number(e.target.value))}
                  helperText="Standard SSD · 30–4095 GiB"
                />
              </div>
            </Panel>
            <Panel title="03 · 访问与网络">
              <div className="form-grid">
                <TextField
                  label="管理员用户名"
                  value={form.username}
                  required
                  onChange={(e) => field("username", e.target.value)}
                />
                <TextField
                  label="认证方式"
                  select
                  value={form.authentication}
                  onChange={(e) =>
                    field(
                      "authentication",
                      e.target.value as "ssh" | "password",
                    )
                  }
                >
                  <MenuItem value="ssh" disabled={windows}>
                    SSH 公钥
                  </MenuItem>
                  <MenuItem value="password">密码</MenuItem>
                </TextField>
                <div className="span-two">
                  {form.authentication === "ssh" ? (
                    <TextField
                      label="RSA SSH 公钥"
                      multiline
                      minRows={3}
                      required
                      value={form.sshKey}
                      onChange={(e) => field("sshKey", e.target.value)}
                      placeholder="ssh-rsa AAAA…"
                    />
                  ) : (
                    <TextField
                      label="管理员密码"
                      type="password"
                      required
                      value={form.password}
                      onChange={(e) => field("password", e.target.value)}
                      helperText="至少 12 位，包含大小写、数字、符号中的三类"
                    />
                  )}
                </div>
                <TextField
                  className="span-two"
                  label="网络协议"
                  select
                  value={networkMode}
                  onChange={(e) => {
                    const mode = e.target.value;
                    setForm((old) => ({
                      ...old,
                      publicIpv4: mode !== "ipv6",
                      ipv6: mode !== "ipv4",
                    }));
                  }}
                  helperText={
                    networkMode === "ipv6"
                      ? "不创建公网 IPv4；IPv6 地址本身免费，虚拟机、磁盘和流量仍按订阅规则收费"
                      : "Standard 公网 IPv4 按时计费；IPv6 地址本身免费，流量及关联资源另计"
                  }
                >
                  <MenuItem value="ipv4">IPv4</MenuItem>
                  <MenuItem value="dual">IPv4 + IPv6</MenuItem>
                  <MenuItem value="ipv6">仅公网 IPv6（保留内网 IPv4）</MenuItem>
                </TextField>
                {networkMode === "ipv6" && (
                  <Alert severity="warning" className="span-two">
                    仅公网 IPv6 模式保留 Azure 所需的内网 IPv4，但不创建公网
                    IPv4、NAT 网关或其他 IPv4 出网服务。连接端必须支持
                    IPv6，机器无法直接访问仅支持 IPv4 的网站、软件源或
                    API；启动脚本及软件安装可能因此失败。
                  </Alert>
                )}
                <Alert severity="warning" className="span-two">
                  新建虚拟机的安全组默认对所有来源开放全部入站端口和协议，启用
                  IPv6 时也放行
                  IPv6。请保护好数据库等服务；系统内防火墙和服务监听设置仍然有效。
                </Alert>
                <div className="span-two">
                  <TextField
                    label="cloud-init / 启动脚本（选填）"
                    multiline
                    minRows={3}
                    value={form.customData}
                    onChange={(e) => field("customData", e.target.value)}
                    disabled={windows}
                  />
                </div>
              </div>
            </Panel>
          </div>
          <aside>
            <Paper className="summary-card">
              <div className="summary-icon">
                <CloudCog size={30} />
              </div>
              <h2>部署摘要</h2>
              <div className="summary-row">
                <span>虚拟机</span>
                <b>{form.name || "未命名"}</b>
              </div>
              <div className="summary-row">
                <span>区域</span>
                <b>{form.location}</b>
              </div>
              <div className="summary-row">
                <span>规格</span>
                <b>{form.size.replace("Standard_", "")}</b>
              </div>
              <div className="summary-row">
                <span>系统镜像</span>
                <b>{form.image.sku}</b>
              </div>
              <div className="summary-row">
                <span>系统盘</span>
                <b>{form.diskSize} GiB SSD</b>
              </div>
              <div className="summary-row">
                <span>公网 IP</span>
                <b>
                  {networkMode === "ipv6"
                    ? "仅 IPv6 · Standard 静态"
                    : networkMode === "dual"
                      ? "IPv4 + IPv6 · Standard 静态"
                      : "IPv4 · Standard 静态"}
                </b>
              </div>
              <div className="summary-row">
                <span>入站规则</span>
                <b>所有来源 · 全端口 / 全协议</b>
              </div>
              <Divider sx={{ my: 3 }} />
              <Alert severity="warning">
                将创建独立资源组及网络资源，可能产生 Azure
                费用。失败后的部分资源会保留以便排查。
              </Alert>
              <TextField
                sx={{ mt: 3 }}
                label="再次输入虚拟机名称确认"
                value={form.confirmation}
                onChange={(e) => field("confirmation", e.target.value)}
              />
              <Button
                fullWidth
                type="submit"
                variant="contained"
                disabled={
                  busy ||
                  operation.running ||
                  !locations.some((region) => region.name === form.location) ||
                  !images.some(
                    (item) => imageValue(item) === imageValue(form.image),
                  ) ||
                  !session.writesEnabled ||
                  !accountId ||
                  !form.name ||
                  form.confirmation !== form.name
                }
                sx={{ mt: 3 }}
                startIcon={
                  busy ? <CircularProgress size={16} /> : <Plus size={17} />
                }
              >
                {busy ? "处理中…" : "创建虚拟机"}
              </Button>
              <p className="page-note">
                创建中留在当前页显示进度；创建并同步成功后自动进入虚拟机管理详情，失败则保留当前配置。
              </p>
            </Paper>
          </aside>
        </div>
      </form>
      <Dialog open={saveOpen} onClose={() => !presetBusy && setSaveOpen(false)}>
        <DialogTitle>{presetSaveId ? "更新预设" : "新建预设"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1, minWidth: 320 }}>
            <LoadError error={presetError} />
            <TextField
              label="预设名称"
              value={presetName}
              autoFocus
              onChange={(e) => setPresetName(e.target.value)}
              helperText="例如「香港 B1s」「东京 2C4G」"
            />
            <TextField
              select
              label="默认预设"
              value={String(presetDefault)}
              onChange={(e) => setPresetDefault(e.target.value === "true")}
              helperText="可保存多个预设；仅一个可设为默认，进入创建页时自动套用"
            >
              <MenuItem value="false">否</MenuItem>
              <MenuItem value="true">是</MenuItem>
            </TextField>
            <Alert severity="info">
              {presetSaveId
                ? "将更新当前选中的预设，不影响其他预设。"
                : "将创建独立的新预设，不覆盖已选中的预设。"}
              预设会保存区域、镜像、规格、系统盘、登录方式与网络设置；不保存虚拟机名称。
              预设含密码时以加密方式存储。
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSaveOpen(false)} disabled={presetBusy}>
            取消
          </Button>
          <Button
            variant="contained"
            disabled={presetBusy || !presetName.trim()}
            onClick={savePresetDialog}
          >
            {presetBusy ? "保存中…" : "保存"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function ExplorePage({
  mode,
  notify,
  session,
}: PageProps & { mode: "resources" | "quota" }) {
  const { data: accounts } = useLoad(() => api<Account[]>("/accounts"), []);
  const [account, setAccount] = useState(""),
    [region, setRegion] = useState(""),
    [regions, setRegions] = useState<Location[]>([]),
    [loadingRegions, setLoadingRegions] = useState(false),
    [regionError, setRegionError] = useState(""),
    [data, setData] = useState<Json[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [group, setGroup] = useState(""),
    [items, setItems] = useState<Json[] | null>(null),
    [deletionGroups, setDeletionGroups] = useState<string[]>([]),
    [selectedGroups, setSelectedGroups] = useState<string[]>([]),
    [deleteResults, setDeleteResults] = useState<TaskItemResult[]>([]);
  const deletion = useInlineTask((task, job) => {
    if (job.accountId !== account) return;
    if (task.results) setDeleteResults(task.results);
    else if (task.status === "succeeded")
      setDeleteResults((results) =>
        results.map((result) => ({ ...result, status: "succeeded" })),
      );
    else
      setDeleteResults((results) =>
        results.map((result) => ({
          ...result,
          status: "failed",
          message: task.error ?? "删除未完成，请检查任务详情",
        })),
      );
    void load();
  });
  useEffect(() => {
    setData(null);
    setItems(null);
    setSelectedGroups([]);
    setDeleteResults([]);
    setDeletionGroups([]);
  }, [account, region, mode]);
  // Region list comes from the selected account.
  useEffect(() => {
    setRegions([]);
    setRegionError("");
    if (!account || mode !== "quota") {
      setLoadingRegions(false);
      return;
    }
    let current = true;
    setLoadingRegions(true);
    api<Location[]>(`/accounts/${account}/locations`)
      .then((list) => {
        if (!current) return;
        setRegions(list);
        setRegion((previous) =>
          list.some((item) => item.name === previous)
            ? previous
            : (list[0]?.name ?? ""),
        );
      })
      .catch((error) => {
        if (current) setRegionError(error.message);
      })
      .finally(() => {
        if (current) setLoadingRegions(false);
      });
    return () => {
      current = false;
    };
  }, [account, mode]);
  async function load() {
    setBusy(true);
    setError("");
    try {
      setData(
        await api(
          `/accounts/${account}/${mode === "quota" ? `quotas?region=${encodeURIComponent(region)}` : "groups"}`,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow={
          mode === "quota" ? "SUBSCRIPTION CAPACITY" : "RESOURCE EXPLORER"
        }
        title={mode === "quota" ? "订阅配额" : "资源浏览器"}
        description={
          mode === "quota"
            ? "按需查询区域配额，在部署之前了解可用容量。"
            : "浏览资源组与云端资源。仅在点击查询时访问 Azure。"
        }
      />
      <LoadError error={error} />
      <Paper className="query-panel">
        <TextField
          select
          label="选择账户"
          value={account}
          onChange={(e) => setAccount(e.target.value)}
        >
          <MenuItem value="" disabled>
            请选择账户
          </MenuItem>
          {accounts?.map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.label}
            </MenuItem>
          ))}
        </TextField>
        {mode === "quota" && (
          <RegionSelect
            regions={regions}
            value={region}
            onChange={setRegion}
            loading={loadingRegions}
            error={regionError}
          />
        )}
        <Button
          variant="contained"
          disabled={
            !account ||
            busy ||
            (mode === "quota" &&
              (loadingRegions || !regions.some((item) => item.name === region)))
          }
          onClick={load}
          startIcon={<Search size={17} />}
        >
          {busy ? "读取中…" : "查询"}
        </Button>
      </Paper>
      {busy && <LinearProgress />}
      {mode === "resources" && data && (
        <div className="batch-actions">
          <span>已选择 {selectedGroups.length} 个资源组</span>
          <Button
            color="error"
            startIcon={<Trash2 size={16} />}
            disabled={
              !session.writesEnabled ||
              !selectedGroups.length ||
              busy ||
              deletion.running
            }
            onClick={() => {
              setDeletionGroups([...selectedGroups]);
            }}
          >
            删除所选资源组
          </Button>
          <span className="muted">
            先核对资源清单，确认后删除资源组及组内全部资源。
          </span>
        </div>
      )}
      <InlineTask
        job={deletion.job}
        task={deletion.task}
        error={deletion.error}
      />
      {deleteResults.map((result) => (
        <Alert
          key={result.name}
          severity={
            result.status === "failed"
              ? "warning"
              : result.status === "succeeded"
                ? "success"
                : "info"
          }
          sx={{ mb: 1 }}
        >
          {result.name}：
          {result.message ??
            (result.status === "succeeded" ? "删除成功" : "已加入删除队列")}
        </Alert>
      ))}
      <TableContainer component={Paper} className="data-table">
        <Table>
          <TableHead>
            <TableRow>
              {mode === "resources" && (
                <TableCell padding="checkbox">
                  <Checkbox
                    slotProps={{ input: { "aria-label": "全选资源组" } }}
                    checked={
                      !!data?.length && selectedGroups.length === data.length
                    }
                    indeterminate={
                      selectedGroups.length > 0 &&
                      selectedGroups.length < (data?.length ?? 0)
                    }
                    onChange={(_, checked) =>
                      setSelectedGroups(
                        checked ? (data?.map((item) => item.name) ?? []) : [],
                      )
                    }
                  />
                </TableCell>
              )}
              {(mode === "quota"
                ? ["配额名称", "已使用", "上限", "使用比例"]
                : ["资源组", "区域", "状态", "操作"]
              ).map((label) => (
                <TableCell key={label}>{label}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.map((item) => (
              <TableRow key={item.id ?? item.name}>
                {mode === "resources" && (
                  <TableCell padding="checkbox">
                    <Checkbox
                      slotProps={{
                        input: { "aria-label": `选择资源组 ${item.name}` },
                      }}
                      checked={selectedGroups.includes(item.name)}
                      onChange={(_, checked) =>
                        setSelectedGroups((current) =>
                          checked
                            ? [...current, item.name]
                            : current.filter((name) => name !== item.name),
                        )
                      }
                    />
                  </TableCell>
                )}
                <TableCell>
                  <b>{item.label ?? item.name}</b>
                  {item.label && (
                    <small className="table-sub">{item.name}</small>
                  )}
                </TableCell>
                <TableCell>
                  {mode === "quota" ? item.current : item.location}
                </TableCell>
                <TableCell>
                  {mode === "quota"
                    ? item.limit
                    : (item.properties?.provisioningState ?? "—")}
                </TableCell>
                <TableCell>
                  {mode === "quota" ? (
                    <LinearProgress
                      variant="determinate"
                      value={
                        item.limit
                          ? Math.min(100, (item.current / item.limit) * 100)
                          : 0
                      }
                      sx={{ borderRadius: 2, minWidth: 120 }}
                    />
                  ) : (
                    <Stack direction="row" spacing={1}>
                      <Button
                        size="small"
                        onClick={async () => {
                          try {
                            setGroup(item.name);
                            setItems(
                              await api(
                                `/accounts/${account}/resources?group=${encodeURIComponent(item.name)}`,
                              ),
                            );
                          } catch (e) {
                            notify((e as Error).message);
                          }
                        }}
                      >
                        查看资源
                      </Button>
                      <IconButton
                        aria-label="删除资源组"
                        disabled={!session.writesEnabled || deletion.running}
                        onClick={() => {
                          setDeletionGroups([item.name]);
                        }}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </Stack>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!data && (
          <Empty
            title="选择账户，开始查询"
            description="结果按需读取，配额查询缓存 5 分钟。"
          />
        )}
        {data?.length === 0 && (
          <Empty title="未找到资源" description="当前查询没有返回记录。" />
        )}
      </TableContainer>
      <Dialog
        open={!!items}
        onClose={() => setItems(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>{group} · 资源</DialogTitle>
        <DialogContent>
          {items?.map((item) => (
            <div className="resource-line" key={item.id}>
              <Folder size={20} />
              <div className="resource-line-main">
                <b>{item.name}</b>
                <span>{item.type}</span>
              </div>
              <Button
                component="a"
                href={`https://portal.azure.com/#resource${item.id}`}
                target="_blank"
                rel="noreferrer"
                endIcon={<ExternalLink size={14} />}
              >
                打开
              </Button>
            </div>
          ))}
          {items?.length === 0 && (
            <Empty title="空资源组" description="该资源组中没有资源。" />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setItems(null)}>关闭</Button>
        </DialogActions>
      </Dialog>
      {!!deletionGroups.length && (
        <GroupDeleteDialog
          accountId={account}
          groups={deletionGroups}
          enabled={session.writesEnabled}
          onClose={() => setDeletionGroups([])}
          onSubmitted={(result) => {
            setDeleteResults(result.results);
            setDeletionGroups([]);
            setSelectedGroups([]);
            if (result.taskId)
              deletion.start({
                id: result.taskId,
                accountId: account,
                target: deletionGroups.join("、"),
                kind: "删除资源组及组内资源",
              });
            notify(
              result.taskId
                ? "资源组删除任务已提交，进度将在当前页面更新"
                : "未执行删除，请查看逐项原因",
            );
          }}
        />
      )}
    </>
  );
}

function TasksPage({ revision }: PageProps) {
  const { data, error, loading, reload } = useLoad(
    () => api<Task[]>("/tasks"),
    [revision],
  );
  useEffect(() => {
    if (
      loading ||
      !data?.some((task) => ["queued", "running"].includes(task.status))
    )
      return;
    const timer = setTimeout(reload, 5000);
    return () => clearTimeout(timer);
  }, [data, loading, reload]);
  return (
    <>
      <Heading
        eyebrow="OPERATIONS & HISTORY"
        title="任务中心"
        description="每一步都有记录。页面刷新后，后台任务仍会继续执行。"
        action={
          <Button startIcon={<RefreshCw size={16} />} onClick={reload}>
            刷新任务
          </Button>
        }
      />
      <LoadError error={error} />
      <Panel title="操作记录">
        {data?.length ? (
          data.map((task) => (
            <div className="task-row" key={task.id}>
              <div className={`task-symbol ${task.status}`}>
                {task.status === "succeeded" ? (
                  <CheckCheck size={20} />
                ) : task.status === "running" ? (
                  <CircularProgress size={20} />
                ) : (
                  <ListChecks size={20} />
                )}
              </div>
              <div className="task-main">
                <b>
                  {task.kind} <span className="muted">/ {task.target}</span>
                </b>
                <p>{task.progress}</p>
                {task.error && (
                  <Alert severity="error" sx={{ my: 1 }}>
                    {task.error}
                  </Alert>
                )}
                {task.results?.map((result) => (
                  <div className="task-result" key={result.name}>
                    <b>{result.name}</b> ·{" "}
                    {result.status === "succeeded"
                      ? "删除成功"
                      : (result.message ?? result.status)}
                  </div>
                ))}
                <small>{date(task.createdAt)}</small>
              </div>
              <Status
                value={task.status === "running" ? "runningTask" : task.status}
              />
            </div>
          ))
        ) : (
          <Empty
            title="暂无后台任务"
            description="同步、创建与管理操作将在这里显示。"
          />
        )}
      </Panel>
    </>
  );
}

function SettingsPage({ session, notify }: PageProps) {
  const { data: audit } = useLoad(() => api<Audit[]>("/audit"), []);
  const [current, setCurrent] = useState(""),
    [password, setPassword] = useState(""),
    [users, setUsers] = useState<ManagedUser[]>([]),
    [open, setOpen] = useState(false),
    [email, setEmail] = useState(""),
    [newPassword, setNewPassword] = useState(""),
    [role, setRole] = useState("user"),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<ManagedUser | null>(null),
    [editEmail, setEditEmail] = useState(""),
    [editRole, setEditRole] = useState("user"),
    [manageError, setManageError] = useState(""),
    [resetTarget, setResetTarget] = useState<ManagedUser | null>(null),
    [resetValue, setResetValue] = useState(""),
    [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null),
    [deleteConfirm, setDeleteConfirm] = useState(""),
    [invites, setInvites] = useState<Invite[]>([]),
    [registrationOpen, setRegistrationOpen] = useState(false),
    [inviteOpen, setInviteOpen] = useState(false),
    [inviteNote, setInviteNote] = useState(""),
    [inviteMaxUses, setInviteMaxUses] = useState("0"),
    [inviteExpiry, setInviteExpiry] = useState("0"),
    [inviteError, setInviteError] = useState("");
  const loadUsers = useCallback(async () => {
    try {
      setUsers(await api<ManagedUser[]>("/users"));
    } catch (e) {
      notify((e as Error).message);
    }
  }, [notify]);
  const loadInvites = useCallback(async () => {
    try {
      const data = await api<{ registrationOpen: boolean; invites: Invite[] }>(
        "/invites",
      );
      setInvites(data.invites);
      setRegistrationOpen(data.registrationOpen);
    } catch (e) {
      notify((e as Error).message);
    }
  }, [notify]);
  useEffect(() => {
    if (session.user?.role === "admin") {
      void loadUsers();
      void loadInvites();
    }
  }, [session.user?.role, loadUsers, loadInvites]);
  return (
    <>
      <Heading
        eyebrow="WORKSPACE SETTINGS"
        title="工作空间设置"
        description="管理登录、安全模式、注册邀请和工作空间成员。"
      />
      <div className="settings-grid">
        <Panel title="登录与安全">
          <div className="settings-content">
            <div className="identity">
              <Avatar src={session.user?.avatarUrl ?? undefined}>
                {session.user?.email[0].toUpperCase()}
              </Avatar>
              <div>
                <b>{session.user?.email}</b>
                <p>{session.user?.role === "admin" ? "管理员" : "普通成员"}</p>
              </div>
            </div>
            <Alert
              severity={session.writesEnabled ? "warning" : "info"}
              sx={{ mb: 3 }}
            >
              {session.writesEnabled
                ? "云端写操作已启用。变更资源需输入名称确认。"
                : "只读模式已启用。云端写操作在服务端被阻止。"}
            </Alert>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await api("/password", "PUT", { current, password });
                  location.reload();
                } catch (error) {
                  notify((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Stack spacing={2}>
                <TextField
                  label="当前密码"
                  type="password"
                  required
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
                <TextField
                  label="新密码（至少 12 位）"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button type="submit" variant="outlined" disabled={busy}>
                  修改密码并重新登录
                </Button>
              </Stack>
            </form>
          </div>
        </Panel>
        <Panel title="最近审计记录">
          <div className="audit-list">
            {audit?.map((item) => (
              <div className="audit-row" key={item.id}>
                <ShieldCheck size={17} />
                <div>
                  <b>{item.action}</b>
                  <span>{item.target}</span>
                  <small>{date(item.createdAt)}</small>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      {session.user?.role === "admin" && (
        <Panel
          title={`工作空间成员（${users.length}）`}
          action={
            <Button
              onClick={() => setOpen(true)}
              startIcon={<Plus size={17} />}
            >
              添加成员
            </Button>
          }
        >
          {users.map((member) => {
            const self = member.id === session.user?.id;
            return (
              <div className="resource-line member-row" key={member.id}>
                <Avatar
                  sx={{ width: 34, height: 34 }}
                  src={member.avatarUrl ?? undefined}
                >
                  {member.email[0].toUpperCase()}
                </Avatar>
                <div className="resource-line-main">
                  <b className="member-email" title={member.email}>
                    {member.email}
                  </b>
                  <span>
                    {member.accounts} 个账户 · {member.machines} 台虚拟机 ·{" "}
                    {member.createdAt ? date(member.createdAt) : ""}
                  </span>
                </div>
                <div className="member-badges">
                  <Chip
                    size="small"
                    color={member.role === "admin" ? "primary" : "default"}
                    label={member.role === "admin" ? "管理员" : "成员"}
                  />
                  <Chip
                    size="small"
                    color={member.disabled ? "error" : "success"}
                    label={member.disabled ? "已停用" : "正常"}
                  />
                </div>
                <div className="member-actions">
                  <Tooltip title="编辑邮箱与角色">
                    <span>
                      <IconButton
                        aria-label="编辑用户"
                        onClick={() => {
                          setEditing(member);
                          setEditEmail(member.email);
                          setEditRole(member.role);
                          setManageError("");
                        }}
                      >
                        <Pencil size={16} />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="重置密码">
                    <IconButton
                      aria-label="重置密码"
                      onClick={() => {
                        setResetTarget(member);
                        setResetValue("");
                        setManageError("");
                      }}
                    >
                      <KeyRound size={16} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip
                    title={
                      self
                        ? "不能停用自己"
                        : member.disabled
                          ? "启用账户"
                          : "停用账户"
                    }
                  >
                    <span>
                      <IconButton
                        aria-label={member.disabled ? "启用用户" : "停用用户"}
                        disabled={self}
                        onClick={async () => {
                          try {
                            await api(`/users/${member.id}`, "PATCH", {
                              disabled: !member.disabled,
                            });
                            await loadUsers();
                            notify(
                              member.disabled ? "账户已启用" : "账户已停用",
                            );
                          } catch (e) {
                            notify((e as Error).message);
                          }
                        }}
                      >
                        {member.disabled ? (
                          <UserCheck size={16} />
                        ) : (
                          <UserX size={16} />
                        )}
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title={self ? "不能删除自己" : "删除用户"}>
                    <span>
                      <IconButton
                        aria-label="删除用户"
                        disabled={self}
                        onClick={() => {
                          setDeleteTarget(member);
                          setDeleteConfirm("");
                          setManageError("");
                        }}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </span>
                  </Tooltip>
                </div>
              </div>
            );
          })}
        </Panel>
      )}
      {session.user?.role === "admin" && (
        <Panel
          title="注册邀请码"
          action={
            <Stack direction="row" spacing={1} alignItems="center">
              <Chip
                size="small"
                color={registrationOpen ? "success" : "default"}
                label={registrationOpen ? "注册已开放" : "注册已关闭"}
              />
              <Button
                size="small"
                onClick={async () => {
                  try {
                    const result = await api<{ registrationOpen: boolean }>(
                      "/invites/registration",
                      "PUT",
                      { open: !registrationOpen },
                    );
                    setRegistrationOpen(result.registrationOpen);
                  } catch (e) {
                    notify((e as Error).message);
                  }
                }}
              >
                {registrationOpen ? "关闭注册" : "开放注册"}
              </Button>
              <Button
                onClick={() => {
                  setInviteNote("");
                  setInviteMaxUses("0");
                  setInviteExpiry("0");
                  setInviteError("");
                  setInviteOpen(true);
                }}
                startIcon={<Plus size={17} />}
              >
                生成邀请码
              </Button>
            </Stack>
          }
        >
          {invites.length ? (
            invites.map((invite) => {
              const expired =
                invite.expiresAt !== null && invite.expiresAt < Date.now();
              const exhausted =
                invite.maxUses > 0 && invite.uses >= invite.maxUses;
              return (
                <div className="resource-line" key={invite.id}>
                  <Ticket size={20} />
                  <div className="resource-line-main">
                    <b className="mono">{invite.code}</b>
                    <span>
                      {invite.note || "未备注"} ·{" "}
                      {invite.maxUses > 0
                        ? `已用 ${invite.uses}/${invite.maxUses}`
                        : `已用 ${invite.uses} · 不限次数`}{" "}
                      ·{" "}
                      {invite.expiresAt === null
                        ? "永久有效"
                        : `至 ${date(invite.expiresAt)}`}
                    </span>
                  </div>
                  <Chip
                    size="small"
                    color={expired || exhausted ? "default" : "success"}
                    label={expired ? "已过期" : exhausted ? "已用尽" : "可用"}
                  />
                  <IconButton
                    aria-label="复制邀请码"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(invite.code)
                        .then(() => notify("邀请码已复制"))
                        .catch(() => notify("复制失败"))
                    }
                  >
                    <Copy size={16} />
                  </IconButton>
                  <IconButton
                    aria-label="删除邀请码"
                    onClick={async () => {
                      try {
                        await api(`/invites/${invite.id}`, "DELETE");
                        await loadInvites();
                      } catch (e) {
                        notify((e as Error).message);
                      }
                    }}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </div>
              );
            })
          ) : (
            <Empty
              title="还没有邀请码"
              description="生成邀请码并开启注册后，受邀用户可以自行注册账户。"
            />
          )}
        </Panel>
      )}
      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>生成邀请码</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <LoadError error={inviteError} />
            <TextField
              label="备注（选填）"
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              helperText="例如：给朋友 A"
            />
            <TextField
              label="使用次数上限"
              type="number"
              value={inviteMaxUses}
              onChange={(e) => setInviteMaxUses(e.target.value)}
              helperText="0 表示不限次数"
            />
            <TextField
              label="有效期"
              select
              value={inviteExpiry}
              onChange={(e) => setInviteExpiry(e.target.value)}
            >
              <MenuItem value="0">永久有效</MenuItem>
              <MenuItem value="1">1 天</MenuItem>
              <MenuItem value="7">7 天</MenuItem>
              <MenuItem value="30">30 天</MenuItem>
              <MenuItem value="90">90 天</MenuItem>
            </TextField>
            <Alert severity="info">
              邀请码格式如 <code>ABCD-EFGH-JKLM-NPQR</code>
              ，可复制发给用户。注册需在管理员开启后方可进行。
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInviteOpen(false)}>取消</Button>
          <Button
            variant="contained"
            onClick={async () => {
              setInviteError("");
              const maxUses = Number(inviteMaxUses);
              const days = Number(inviteExpiry);
              if (!Number.isInteger(maxUses) || maxUses < 0) {
                setInviteError("使用次数必须是不小于 0 的整数");
                return;
              }
              try {
                await api("/invites", "POST", {
                  note: inviteNote,
                  maxUses,
                  expiresInDays: days === 0 ? null : days,
                });
                setInviteOpen(false);
                await loadInvites();
                notify("邀请码已生成");
              } catch (e) {
                setInviteError((e as Error).message);
              }
            }}
          >
            生成
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>添加工作空间成员</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <TextField
              label="邮箱"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="初始密码（至少 12 位）"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <TextField
              select
              label="角色"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <MenuItem value="user">普通成员</MenuItem>
              <MenuItem value="admin">管理员</MenuItem>
            </TextField>
            <Alert severity="info">
              成员只能访问自己接入的 Azure 账户和资源。
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>取消</Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/users", "POST", {
                  email,
                  password: newPassword,
                  role,
                });
                setUsers(await api("/users"));
                setOpen(false);
                setNewPassword("");
                notify("成员已创建");
              } catch (e) {
                notify((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            创建成员
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>编辑成员</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <LoadError error={manageError} />
            <TextField
              label="邮箱"
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
            />
            <TextField
              select
              label="角色"
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
            >
              <MenuItem value="user">普通成员</MenuItem>
              <MenuItem value="admin">管理员</MenuItem>
            </TextField>
            <Alert severity="info">
              修改邮箱或角色后，该成员的登录会话会失效，需要重新登录。
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)}>取消</Button>
          <Button
            variant="contained"
            onClick={async () => {
              if (!editing) return;
              setManageError("");
              try {
                await api(`/users/${editing.id}`, "PATCH", {
                  email: editEmail,
                  role: editRole,
                });
                setEditing(null);
                await loadUsers();
                notify("成员已更新");
              } catch (e) {
                setManageError((e as Error).message);
              }
            }}
          >
            保存
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!resetTarget}
        onClose={() => setResetTarget(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>重置密码</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <LoadError error={manageError} />
            <Alert severity="warning">
              将为 {resetTarget?.email}{" "}
              设置新密码，该成员的所有登录会话会立即失效。
            </Alert>
            <TextField
              label="新密码（至少 12 位）"
              type="password"
              value={resetValue}
              onChange={(e) => setResetValue(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetTarget(null)}>取消</Button>
          <Button
            variant="contained"
            disabled={resetValue.length < 12}
            onClick={async () => {
              if (!resetTarget) return;
              setManageError("");
              try {
                await api(`/users/${resetTarget.id}/password`, "PUT", {
                  password: resetValue,
                });
                setResetTarget(null);
                notify("密码已重置");
              } catch (e) {
                setManageError((e as Error).message);
              }
            }}
          >
            重置
          </Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={!!deleteTarget}
        title="删除成员"
        description={`将删除 ${deleteTarget?.email} 及其在本地的 Azure 账户、虚拟机缓存、预设和审计记录。云端资源不会被删除。`}
        target={deleteTarget?.email ?? ""}
        value={deleteConfirm}
        onChange={setDeleteConfirm}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            await api(`/users/${deleteTarget!.id}`, "DELETE");
            setDeleteTarget(null);
            await loadUsers();
            notify("成员已删除");
          } catch (e) {
            notify((e as Error).message);
          }
        }}
      />
    </>
  );
}

const nav = [
  { page: "overview", label: "概览", icon: LayoutDashboard },
  { page: "accounts", label: "云账户", icon: Cloud },
  { page: "machines", label: "虚拟机", icon: Server },
  { page: "ai", label: "AI 模型", icon: Bot },
  { page: "resources", label: "资源浏览器", icon: Folder },
  { page: "quota", label: "订阅配额", icon: Gauge },
  { page: "tasks", label: "任务中心", icon: ListChecks },
  { page: "settings", label: "设置", icon: Settings },
] as const;
function App() {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [startupError, setStartupError] = useState(""),
    [page, setPage] = useState<Page>(
      (location.hash.slice(1).split("?")[0] || "overview") as Page,
    ),
    [mobile, setMobile] = useState(false),
    [toast, setToast] = useState(""),
    [revision, setRevision] = useState(0);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("azpanel-theme-v2") === "dark";
    } catch {
      return false;
    }
  });
  const theme = useMemo(() => makeTheme(dark), [dark]);
  const notify = useCallback((message: string) => setToast(message), []);
  const navigate = (next: Page, params?: Record<string, string>) => {
    location.hash =
      next + (params ? "?" + new URLSearchParams(params).toString() : "");
    setPage(next);
    setMobile(false);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    api<Session>("/session")
      .then((value) => {
        setSession(value);
        setCsrf(value.csrf);
      })
      .catch((e) => setStartupError(e.message))
      .finally(() => setReady(true));
    const listener = () =>
      setPage((location.hash.slice(1).split("?")[0] || "overview") as Page);
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  const props = { navigate, notify, session: session!, revision };
  const navigation = (
    <div className="sidebar-inner">
      <div className="brand">
        <div className="brand-mark">
          <Cloud size={23} />
        </div>
        azpanel<span>2.0</span>
      </div>
      <div className="workspace-pill">
        <div className="workspace-avatar">A</div>
        <div>
          <b>我的工作空间</b>
          <small>Azure infrastructure</small>
        </div>
        <ChevronRight size={16} />
      </div>
      <div className="nav-label">WORKSPACE</div>
      <nav>
        {nav.map((item) => (
          <button
            key={item.page}
            className={`nav-item ${page === item.page || (page === "create" && item.page === "machines") ? "active" : ""}`}
            onClick={() => navigate(item.page)}
          >
            <item.icon size={20} strokeWidth={1.8} />
            <span>{item.label}</span>
            {item.page === "tasks" && <span className="nav-mini-dot" />}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-tip">
          <ShieldCheck size={23} />
          <b>{session?.writesEnabled ? "操作由你掌控" : "安心的只读模式"}</b>
          <p>
            {session?.writesEnabled
              ? "所有资源变更都将记录在任务中心。"
              : "浏览与同步资源，不改动云端配置。"}
          </p>
          <button onClick={() => navigate("settings")}>
            工作空间设置 <ArrowUpRight size={15} />
          </button>
        </div>
        <a
          className="source-link"
          href="https://github.com/zkysimon/azpanel"
          target="_blank"
          rel="noreferrer"
        >
          开源，让管理更透明 <ExternalLink size={13} />
        </a>
      </div>
    </div>
  );
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <div data-theme={dark ? "dark" : "light"}>
        {!ready ? (
          <div className="splash">
            <Cloud size={48} />
            <CircularProgress size={24} />
          </div>
        ) : startupError ? (
          <div className="splash">
            <Alert severity="error">无法连接服务：{startupError}</Alert>
            <Button onClick={() => location.reload()}>重试</Button>
          </div>
        ) : !session?.user ? (
          <Login onLogin={setSession} />
        ) : (
          <div className="app-layout">
            <aside className="sidebar">{navigation}</aside>
            <Drawer
              open={mobile}
              onClose={() => setMobile(false)}
              slotProps={{ paper: { sx: { width: 268 } } }}
            >
              {navigation}
            </Drawer>
            <div className="workspace">
              <header className="topbar">
                <div className="breadcrumbs">
                  <IconButton
                    className="mobile-menu"
                    aria-label="打开导航"
                    onClick={() => setMobile(true)}
                  >
                    <Menu size={21} />
                  </IconButton>
                  <span>工作空间</span>
                  <ChevronRight size={15} />
                  <b>
                    {page === "create"
                      ? "创建虚拟机"
                      : (nav.find((item) => item.page === page)?.label ??
                        "概览")}
                  </b>
                </div>
                <div className="topbar-actions">
                  <span className="mode-badge">
                    <span />
                    {session.writesEnabled ? "云端管理已启用" : "只读模式"}
                  </span>
                  <Tooltip title={dark ? "切换浅色模式" : "切换深色模式"}>
                    <IconButton
                      aria-label="切换主题"
                      onClick={() =>
                        setDark((old) => {
                          try {
                            localStorage.setItem(
                              "azpanel-theme-v2",
                              !old ? "dark" : "light",
                            );
                          } catch {}
                          return !old;
                        })
                      }
                    >
                      {dark ? <Sun size={19} /> : <Moon size={19} />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="任务中心">
                    <IconButton
                      aria-label="任务中心"
                      onClick={() => navigate("tasks")}
                    >
                      <Bell size={19} />
                    </IconButton>
                  </Tooltip>
                  <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
                  <Tooltip title={session.user.email}>
                    <Avatar
                      className="user-avatar"
                      src={session.user.avatarUrl ?? undefined}
                      onClick={() => navigate("settings")}
                    >
                      {session.user.email[0].toUpperCase()}
                    </Avatar>
                  </Tooltip>
                  <Tooltip title="退出登录">
                    <IconButton
                      aria-label="退出登录"
                      onClick={async () => {
                        try {
                          await api("/logout", "POST");
                          setCsrf("");
                          setSession(null);
                        } catch (e) {
                          notify((e as Error).message);
                        }
                      }}
                    >
                      <LogOut size={17} />
                    </IconButton>
                  </Tooltip>
                </div>
              </header>
              <main className="main-content" key={page}>
                {page === "ai" ? (
                  <Suspense fallback={<LinearProgress />}>
                    <AiPage {...props} />
                  </Suspense>
                ) : page === "accounts" ? (
                  <AccountsPage {...props} />
                ) : page === "machines" ? (
                  <MachinesPage {...props} />
                ) : page === "create" ? (
                  <CreatePage {...props} />
                ) : page === "resources" || page === "quota" ? (
                  <ExplorePage {...props} mode={page} />
                ) : page === "tasks" ? (
                  <TasksPage {...props} />
                ) : page === "settings" ? (
                  <SettingsPage {...props} />
                ) : (
                  <OverviewPage {...props} />
                )}
              </main>
              <footer className="app-footer">
                <span>azpanel · 为简单的云管理而构建</span>
                <span>
                  本地加密存储 <ShieldCheck size={13} />
                </span>
              </footer>
            </div>
          </div>
        )}
      </div>
      <Snackbar
        open={!!toast}
        autoHideDuration={6000}
        onClose={() => setToast("")}
        message={toast}
        action={
          <IconButton
            color="inherit"
            aria-label="关闭提示"
            onClick={() => setToast("")}
          >
            <X size={17} />
          </IconButton>
        }
      />
    </ThemeProvider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
