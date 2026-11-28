import {
  appendTransactionMessageInstructions,
  compileTransaction,
  createTransactionMessage,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signAndSendTransactionMessageWithSigners,
  type Address,
  type Instruction,
} from "@solana/kit";
import type { AegisSolanaClient } from "@/components/providers";

export interface SimulationPreviewResult {
  ok: boolean;
  unitsConsumed: string | null;
  logs: string[];
  errorMessage: string | null;
}

export interface SendTxResult {
  signature: string;
  txVersionUsed: "v1" | "v0";
}

function formatRpcError(err: unknown): string {
  if (!err) return "Unknown simulation error";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err, (_k, v) =>
      typeof v === "bigint" ? v.toString() : v,
    );
  } catch {
    return String(err);
  }
}

function extractSolanaErrorMessage(err: unknown): string {
  const parts: string[] = [];
  const logs: string[] = [];
  let cur: unknown = err;
  let depth = 0;

  while (cur && depth < 6) {
    if (typeof cur === "object") {
      const record = cur as {
        message?: unknown;
        cause?: unknown;
        context?: { logs?: unknown; err?: unknown; [k: string]: unknown };
      };
      if (typeof record.message === "string" && record.message.trim()) {
        const cleaned = record.message
          .replace(/\s*Inspect the `cause` property of this error to learn more\.?/i, "")
          .trim();
        if (cleaned && !parts.includes(cleaned)) {
          parts.push(cleaned);
        }
      }
      if (Array.isArray(record.context?.logs)) {
        for (const line of record.context.logs) {
          if (typeof line === "string") logs.push(line);
        }
      }
      if (record.context?.err && parts.length < 3) {
        parts.push(`RPC error: ${formatRpcError(record.context.err)}`);
      }
      cur = record.cause;
    } else {
      parts.push(String(cur));
      break;
    }
    depth += 1;
  }

  const keyLog = logs.find(
    (line) =>
      line.includes("Error Code:") ||
      line.includes("Program failed") ||
      line.includes("failed:") ||
      line.includes("already in use") ||
      line.includes("insufficient"),
  );
  if (keyLog) {
    parts.push(keyLog);
  }

  const combined = parts.join(" — ");
  if (
    combined.includes("AccountNotFound") ||
    combined.includes("ProgramAccountNotFound") ||
    combined.includes("InvalidProgramForExecution")
  ) {
    return `${combined} (The aegis_protocol program may not be deployed on the active RPC cluster.)`;
  }
  return combined || formatRpcError(err);
}

export async function simulateInstructions(
  client: AegisSolanaClient,
  payerAddress: Address,
  instructions: Instruction[],
): Promise<SimulationPreviewResult> {
  try {
    const { value: latestBlockhash } = await client.rpc
      .getLatestBlockhash()
      .send();

    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(payerAddress, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    );
    const compiled = compileTransaction(msg);
    const encoded = getBase64EncodedWireTransaction(compiled);

    const sim = await client.rpc
      .simulateTransaction(encoded, {
        encoding: "base64",
        sigVerify: false,
      })
      .send();

    const logs = sim.value.logs ?? [];
    if (sim.value.err) {
      const aegisErrLog = logs.find(
        (line) =>
          line.includes("Error Code:") || line.includes("FirewallBlocked"),
      );
      return {
        ok: false,
        unitsConsumed: sim.value.unitsConsumed?.toString() ?? null,
        logs,
        errorMessage: aegisErrLog ?? formatRpcError(sim.value.err),
      };
    }

    return {
      ok: true,
      unitsConsumed: sim.value.unitsConsumed?.toString() ?? null,
      logs,
      errorMessage: null,
    };
  } catch (err) {
    return {
      ok: false,
      unitsConsumed: null,
      logs: [],
      errorMessage: formatRpcError(err),
    };
  }
}

export async function sendInstructionsWithVersionFallback(
  client: AegisSolanaClient,
  instructions: Instruction[],
): Promise<SendTxResult> {
  const connected = client.wallet.getState().connected;
  if (!connected || !connected.signer) {
    throw new Error("Connect a signing-capable Solana wallet first.");
  }

  const supportsV1 = connected.supportedTransactionVersions.has(1);
  if (supportsV1) {
    try {
      const result = await client.sendTransaction(instructions);
      const signature =
        typeof result.context.signature === "string"
          ? result.context.signature
          : getBase58Decoder().decode(result.context.signature);
      return { signature, txVersionUsed: "v1" };
    } catch (err) {
      const msg = extractSolanaErrorMessage(err).toLowerCase();
      const isVersionUnsupported =
        msg.includes("version") || msg.includes("unsupported");
      if (!isVersionUnsupported) {
        throw new Error(extractSolanaErrorMessage(err));
      }
    }
  }

  try {
    const { value: latestBlockhash } = await client.rpc
      .getLatestBlockhash()
      .send();

    const v0Message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(connected.signer!, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    );

    const signatureBytes =
      await signAndSendTransactionMessageWithSigners(v0Message);
    const signature = getBase58Decoder().decode(signatureBytes);

    return { signature, txVersionUsed: "v0" };
  } catch (err) {
    throw new Error(extractSolanaErrorMessage(err));
  }
}
