import { randomUUID } from "node:crypto";
import { connect as netConnect, isIP, type Socket } from "node:net";
import { hostname } from "node:os";
import { createInterface } from "node:readline";
import { connect as tlsConnect } from "node:tls";

/**
 * LIT-25 : envoi des emails sans dépendance externe. En production, un relais
 * SMTP de l'intranet est configuré par variables d'environnement ; sans
 * `SMTP_HOST`, le message est seulement journalisé (dev, démo).
 */
export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

export type MailTransport = (message: MailMessage) => Promise<void>;

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  from: string;
  user?: string;
  password?: string;
  timeoutMs?: number;
};

export type ConsoleLogger = (line: string) => void;

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+$/;
const ASCII_SAFE = /^[\x20-\x7E]*$/;

function safeHostname() {
  return (hostname() || "localhost").replace(/[^A-Za-z0-9.-]/g, "") || "localhost";
}

function validateAddress(value: string, label: string) {
  if (/[\r\n]/.test(value) || !EMAIL_RE.test(value.trim())) {
    throw new Error(`Adresse email ${label} invalide.`);
  }
  return value.trim();
}

function envelopeFrom(from: string) {
  const match = /<\s*([^<>\s]+)\s*>/.exec(from);
  return validateAddress(match ? match[1] : from, "expéditrice");
}

function encodeHeader(value: string) {
  const clean = value.replace(/[\r\n]+/g, " ");
  if (ASCII_SAFE.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function base64Body(text: string) {
  const encoded = Buffer.from(text, "utf8").toString("base64");
  const lines: string[] = [];
  for (let index = 0; index < encoded.length; index += 76) {
    lines.push(encoded.slice(index, index + 76));
  }
  return lines.join("\r\n");
}

function buildRawMessage(message: MailMessage, from: string, to: string) {
  return [
    `From: ${encodeHeader(from)}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(message.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomUUID()}@${safeHostname()}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(message.text),
  ].join("\r\n");
}

function connectSmtp(config: SmtpConfig): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = config.secure
      ? tlsConnect(
          {
            host: config.host,
            port: config.port,
            servername: isIP(config.host) ? undefined : config.host,
          },
          () => resolve(socket),
        )
      : netConnect({ host: config.host, port: config.port }, () => resolve(socket));
    socket.once("error", reject);
    socket.setTimeout(config.timeoutMs ?? 15_000, () => {
      socket.destroy(new Error("Délai SMTP dépassé."));
    });
  });
}

async function sendSmtp(config: SmtpConfig, to: string, from: string, raw: string) {
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("Port SMTP invalide.");
  }
  if (config.user && !config.secure) {
    throw new Error("SMTP_SECURE=true est requis pour authentifier sur le serveur SMTP.");
  }

  const socket = await connectSmtp(config);
  const reader = createInterface({ input: socket, crlfDelay: Infinity });
  const lines = reader[Symbol.asyncIterator]();
  let settled = false;
  let fail!: (error: Error) => void;
  const failure = new Promise<never>((_, reject) => {
    fail = reject;
  });
  failure.catch(() => undefined);
  socket.on("error", (error) => fail(error));
  socket.on("close", () => {
    if (!settled) fail(new Error("Connexion SMTP fermée."));
  });

  const nextLine = async () => {
    const result = await Promise.race<IteratorResult<string>>([lines.next(), failure]);
    if (result.done) throw new Error("Connexion SMTP fermée.");
    return result.value;
  };

  const readResponse = async () => {
    const responseLines: string[] = [];
    for (;;) {
      const line = await nextLine();
      responseLines.push(line);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (!match) throw new Error(`Réponse SMTP invalide : ${line}`);
      if (match[2] === " ") {
        return { code: Number(match[1]), lines: responseLines };
      }
    }
  };

  const expect = async (expected: number | number[]) => {
    const response = await readResponse();
    const codes = Array.isArray(expected) ? expected : [expected];
    if (!codes.includes(response.code)) {
      throw new Error(`Erreur SMTP ${response.code} : ${response.lines.join(" ")}`);
    }
    return response;
  };

  const command = async (line: string, expected: number | number[]) => {
    socket.write(`${line}\r\n`);
    return expect(expected);
  };

  try {
    await expect(220);
    await command(`EHLO ${safeHostname()}`, 250);
    if (config.user) {
      const token = Buffer.from(`\u0000${config.user}\u0000${config.password ?? ""}`, "utf8").toString(
        "base64",
      );
      await command(`AUTH PLAIN ${token}`, 235);
    }
    await command(`MAIL FROM:<${from}>`, 250);
    await command(`RCPT TO:<${to}>`, [250, 251]);
    await command("DATA", 354);
    socket.write(`${raw}\r\n.\r\n`);
    await expect(250);
    settled = true;
    socket.write("QUIT\r\n");
    socket.end();
  } finally {
    reader.close();
    socket.destroy();
  }
}

export function createSmtpTransport(config: SmtpConfig): MailTransport {
  return async (message) => {
    const to = validateAddress(message.to, "destinataire");
    const from = envelopeFrom(config.from);
    const raw = buildRawMessage(message, config.from, to);
    await sendSmtp(config, to, from, raw);
  };
}

export function createConsoleTransport(log: ConsoleLogger = console.info): MailTransport {
  return async (message) => {
    log(
      `[mail] SMTP non configuré — email non envoyé à ${message.to}\nSujet : ${message.subject}\n\n${message.text}`,
    );
  };
}

export function getMailTransport(env: NodeJS.ProcessEnv = process.env): MailTransport {
  const host = env.SMTP_HOST?.trim();
  if (!host) return createConsoleTransport();
  return createSmtpTransport({
    host,
    port: env.SMTP_PORT ? Number(env.SMTP_PORT) : 25,
    secure: env.SMTP_SECURE === "true",
    from: env.SMTP_FROM?.trim() || "LITAN <no-reply@litan.local>",
    user: env.SMTP_USER?.trim() || undefined,
    password: env.SMTP_PASSWORD || undefined,
  });
}

export async function sendMail(message: MailMessage, transport?: MailTransport) {
  await (transport ?? getMailTransport())(message);
}
