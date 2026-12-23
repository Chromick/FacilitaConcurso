/**
 * Login inicial LOCAL (sem backend ainda — Supabase é fatia futura).
 *
 * Usuários e sessão vivem no localStorage deste aparelho. A senha nunca
 * é guardada em texto puro: guardamos salt aleatório + SHA-256(salt+senha)
 * via crypto.subtle. Sem backend não há recuperação de senha nem
 * sincronização entre aparelhos — a UI diz isso com honestidade.
 *
 * Dados do app são namespaced por usuário: `scopedKey(base)` devolve
 * `${base}:${userId}` para a sessão atual. A PRIMEIRA conta criada neste
 * aparelho herda (copia, sem apagar) os dados legados sem namespace;
 * contas seguintes começam do zero.
 */

export type AuthUser = { id: string; name: string; email: string };

type StoredUser = AuthUser & {
  salt: string;
  hash: string;
  /** "sha256" normal; "fallback" só em contexto sem crypto.subtle. */
  hashAlg: "sha256" | "fallback";
  createdAt: string;
};

const USERS_KEY = "facilita-concurso:users:v1";
const SESSION_KEY = "facilita-concurso:session:v1";

/** Chaves de dados de antes do login (sem namespace de usuário). */
const LEGACY_DATA_KEYS = [
  "facilita-concurso:data:v1",
  "facilita-concurso:answers:v1",
  "facilita-concurso:simulados:v1",
  "facilita-concurso:estudo:v1",
  "facilita-concurso:catalogo-favoritos:v1",
  "facilita-concurso:catalogo-local:v1",
  "facilita-concurso:simulado-fiel:draft:v1",
];

function loadUsers(): StoredUser[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(USERS_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (u): u is StoredUser =>
        !!u &&
        typeof u === "object" &&
        typeof (u as StoredUser).id === "string" &&
        typeof (u as StoredUser).email === "string" &&
        typeof (u as StoredUser).salt === "string" &&
        typeof (u as StoredUser).hash === "string",
    );
  } catch {
    return [];
  }
}

function saveUsers(users: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(
  salt: string,
  password: string,
): Promise<{ hash: string; hashAlg: StoredUser["hashAlg"] }> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return { hash, hashAlg: "sha256" };
  }
  // Fallback documentado: contexto sem crypto.subtle (ex.: http fora de
  // localhost). NÃO é criptografia de verdade — só evita texto puro até
  // o backend (Supabase) assumir a autenticação.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let round = 0; round < 1000; round++) {
    for (let i = 0; i < input.length; i++) {
      h1 = Math.imul(h1 ^ input.charCodeAt(i), 0x01000193) >>> 0;
      h2 = Math.imul(h2 + input.charCodeAt(i) + round, 0x85ebca6b) >>> 0;
    }
  }
  return { hash: `${h1.toString(16)}-${h2.toString(16)}`, hashAlg: "fallback" };
}

function startSession(userId: string) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ userId, since: new Date().toISOString() }));
}

function publicUser(user: StoredUser): AuthUser {
  return { id: user.id, name: user.name, email: user.email };
}

/** Usuário da sessão atual, ou null. Seguro chamar após montar (client). */
export function currentUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as { userId?: unknown } | null;
    if (!session || typeof session.userId !== "string") return null;
    const user = loadUsers().find((u) => u.id === session.userId);
    return user ? publicUser(user) : null;
  } catch {
    return null;
  }
}

/**
 * Chave de dados do usuário logado. Sem sessão devolve a chave base —
 * o portão de login impede o app de ler/gravar dados nesse estado.
 */
export function scopedKey(base: string): string {
  const user = currentUser();
  return user ? `${base}:${user.id}` : base;
}

/** Primeira conta herda os dados legados (cópia; o legado fica intacto). */
function inheritLegacyData(userId: string) {
  for (const key of LEGACY_DATA_KEYS) {
    try {
      const legacy = localStorage.getItem(key);
      if (legacy !== null && localStorage.getItem(`${key}:${userId}`) === null) {
        localStorage.setItem(`${key}:${userId}`, legacy);
      }
    } catch {
      // localStorage indisponível: a conta começa do zero mesmo assim.
    }
  }
}

export type AuthResult = { user: AuthUser } | { error: string };

export async function register(name: string, email: string, password: string): Promise<AuthResult> {
  const cleanName = name.trim();
  const cleanEmail = normalizeEmail(email);
  if (cleanName.length < 2) return { error: "Conta pra gente seu nome (pelo menos 2 letras)." };
  if (!isValidEmail(cleanEmail)) return { error: "Esse e-mail não parece válido. Confere e tenta de novo." };
  if (password.length < 6) return { error: "A senha precisa ter pelo menos 6 caracteres." };

  const users = loadUsers();
  if (users.some((u) => u.email === cleanEmail)) {
    return { error: "Já existe uma conta com esse e-mail neste aparelho. Tenta entrar." };
  }

  const salt = randomHex(16);
  const { hash, hashAlg } = await hashPassword(salt, password);
  const user: StoredUser = {
    id: `user-${randomHex(8)}`,
    name: cleanName,
    email: cleanEmail,
    salt,
    hash,
    hashAlg,
    createdAt: new Date().toISOString(),
  };
  const isFirstAccount = users.length === 0;
  saveUsers([...users, user]);
  if (isFirstAccount) inheritLegacyData(user.id);
  startSession(user.id);
  return { user: publicUser(user) };
}

export async function login(email: string, password: string): Promise<AuthResult> {
  const cleanEmail = normalizeEmail(email);
  const user = loadUsers().find((u) => u.email === cleanEmail);
  // Erro genérico de propósito: não revela se o e-mail existe.
  if (!user) return { error: "E-mail ou senha incorretos." };
  const { hash } = await hashPassword(user.salt, password);
  if (hash !== user.hash) return { error: "E-mail ou senha incorretos." };
  startSession(user.id);
  return { user: publicUser(user) };
}

export function logout() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // sem localStorage: nada a encerrar
  }
}
