import { createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createConsoleTransport, createSmtpTransport } from "./mail";

type CapturedMessage = { data: string; transcript: string[] };

type FakeSmtp = {
  port: number;
  messages: CapturedMessage[];
  close: () => Promise<void>;
};

const servers: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
});

function startFakeSmtp(options: { rejectRcpt?: boolean } = {}): Promise<FakeSmtp> {
  const messages: CapturedMessage[] = [];
  const transcript: string[] = [];

  const server = createServer((socket) => {
    socket.write("220 fake.smtp ESMTP\r\n");
    let buffer = "";
    let inData = false;
    let data = "";
    let connectionTranscript: string[] = [];

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          data += buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          messages.push({ data, transcript: [...connectionTranscript] });
          data = "";
          socket.write("250 2.0.0 OK queued\r\n");
          continue;
        }
        const newline = buffer.indexOf("\r\n");
        if (newline === -1) return;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 2);
        transcript.push(line);
        connectionTranscript.push(line);
        if (line.startsWith("EHLO")) {
          socket.write("250-fake.smtp\r\n250 AUTH PLAIN\r\n");
        } else if (line.startsWith("MAIL FROM:")) {
          socket.write("250 2.1.0 OK\r\n");
        } else if (line.startsWith("RCPT TO:")) {
          if (options.rejectRcpt) socket.write("550 5.1.1 No such user\r\n");
          else socket.write("250 2.1.5 OK\r\n");
        } else if (line === "DATA") {
          inData = true;
          connectionTranscript = connectionTranscript.filter((entry) => !entry.startsWith("QUIT"));
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (line === "QUIT") {
          socket.write("221 2.0.0 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 OK\r\n");
        }
      }
    });
    socket.on("error", () => undefined);
  });

  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        port,
        messages,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

function decodeBody(data: string) {
  const separator = data.indexOf("\r\n\r\n");
  const headers = data.slice(0, separator);
  const body = data.slice(separator + 4).replace(/\r\n/g, "");
  return { headers, body: Buffer.from(body, "base64").toString("utf8") };
}

describe("LIT-25 — transport SMTP", () => {
  it("envoie un email complet au serveur SMTP configuré", async () => {
    const smtp = await startFakeSmtp();
    const send = createSmtpTransport({
      host: "127.0.0.1",
      port: smtp.port,
      secure: false,
      from: "LITAN <no-reply@litan.local>",
    });

    await send({
      to: "membre@test.local",
      subject: "Demande d'emprunt validée — REF-01",
      text: "Bonjour,\nVotre demande est validée.",
    });

    expect(smtp.messages).toHaveLength(1);
    const [message] = smtp.messages;
    expect(message.transcript).toContain("MAIL FROM:<no-reply@litan.local>");
    expect(message.transcript).toContain("RCPT TO:<membre@test.local>");
    const { headers, body } = decodeBody(message.data);
    expect(headers).toContain("To: membre@test.local");
    expect(headers).toContain("Content-Type: text/plain; charset=utf-8");
    expect(headers).toContain("Subject: =?UTF-8?B?");
    expect(body).toBe("Bonjour,\nVotre demande est validée.");
  });

  it("refuse une adresse destinataire contenant un saut de ligne", async () => {
    const smtp = await startFakeSmtp();
    const send = createSmtpTransport({
      host: "127.0.0.1",
      port: smtp.port,
      secure: false,
      from: "LITAN <no-reply@litan.local>",
    });

    await expect(
      send({ to: "membre@test.local\r\nBcc: intrus@test.local", subject: "Test", text: "Test" }),
    ).rejects.toThrow(/destinataire/i);
    expect(smtp.messages).toHaveLength(0);
  });

  it("propage le refus du serveur SMTP", async () => {
    const smtp = await startFakeSmtp({ rejectRcpt: true });
    const send = createSmtpTransport({
      host: "127.0.0.1",
      port: smtp.port,
      secure: false,
      from: "LITAN <no-reply@litan.local>",
    });

    await expect(send({ to: "inconnu@test.local", subject: "Test", text: "Test" })).rejects.toThrow(
      /550/,
    );
    expect(smtp.messages).toHaveLength(0);
  });

  it("journalise l'email sans SMTP configuré", async () => {
    const lines: string[] = [];
    const send = createConsoleTransport((line) => lines.push(line));

    await send({ to: "membre@test.local", subject: "Test", text: "Corps du message" });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("membre@test.local");
    expect(lines[0]).toContain("Test");
    expect(lines[0]).toContain("Corps du message");
  });
});
