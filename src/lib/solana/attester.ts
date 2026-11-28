import {
  address,
  appendTransactionMessageInstructions,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createTransactionMessage,
  getSignatureFromTransaction,
  isAddress,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type TransactionSigner,
} from "@solana/kit";
import {
  buildCreateAttestationInstruction,
  buildUpdateAttestationInstruction,
  decodeTokenAttestation,
  findTokenAttestationPda,
} from "@/lib/solana/aegis-program";
import {
  createServerRpc,
  createServerRpcSubscriptions,
  type SolanaCluster,
} from "@/lib/solana/rpc";
import type { AuditVerdict } from "@/lib/types";

export interface PublishAttestationResult {
  attestationPda: string | null;
  attestationTx: string | null;
  degradedReason?: string;
}

async function loadAttesterSigner(): Promise<TransactionSigner | null> {
  const raw = process.env.AEGIS_ATTESTER_SECRET_KEY?.trim();
  if (!raw) return null;

  try {
    if (raw.startsWith("[")) {
      const arr = JSON.parse(raw) as number[];
      if (!Array.isArray(arr) || arr.length !== 64) return null;
      return await createKeyPairSignerFromBytes(Uint8Array.from(arr));
    }
    return null;
  } catch {
    return null;
  }
}

export async function publishTokenAttestation(params: {
  mintAddress: string;
  trustScore: number;
  verdict: AuditVerdict;
  flagsBitmask: number;
  evidenceHashHex: string;
  cluster?: SolanaCluster;
}): Promise<PublishAttestationResult> {
  if (!isAddress(params.mintAddress)) {
    return { attestationPda: null, attestationTx: null };
  }

  const mint = address(params.mintAddress);
  const attestationPda = await findTokenAttestationPda(mint);
  const signer = await loadAttesterSigner();
  if (!signer) {
    return {
      attestationPda,
      attestationTx: null,
      degradedReason: "AEGIS_ATTESTER_SECRET_KEY not configured",
    };
  }

  const cluster = params.cluster ?? "devnet";
  const rpc = createServerRpc(cluster);
  const rpcSubscriptions = createServerRpcSubscriptions(cluster);

  try {
    const existing = await rpc
      .getAccountInfo(attestationPda, { encoding: "base64" })
      .send();

    let ix;
    if (existing.value) {
      const decoded = decodeTokenAttestation(
        attestationPda,
        Uint8Array.from(Buffer.from(existing.value.data[0], "base64")),
      );
      if (decoded && decoded.attester !== signer.address) {
        return {
          attestationPda,
          attestationTx: null,
          degradedReason: "Existing attestation owned by another attester",
        };
      }
      ix = await buildUpdateAttestationInstruction({
        attester: signer.address,
        mint,
        trustScore: params.trustScore,
        verdict: params.verdict,
        flagsBitmask: params.flagsBitmask,
        evidenceHashHex: params.evidenceHashHex,
      });
    } else {
      ix = await buildCreateAttestationInstruction({
        attester: signer.address,
        mint,
        trustScore: params.trustScore,
        verdict: params.verdict,
        flagsBitmask: params.flagsBitmask,
        evidenceHashHex: params.evidenceHashHex,
      });
    }

    const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions([ix], m),
    );
    const signedTx = await signTransactionMessageWithSigners(msg);
    assertIsTransactionWithBlockhashLifetime(signedTx);

    const sendAndConfirm = sendAndConfirmTransactionFactory({
      rpc,
      rpcSubscriptions,
    });
    await sendAndConfirm(signedTx, { commitment: "confirmed" });
    return {
      attestationPda,
      attestationTx: getSignatureFromTransaction(signedTx),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Attestation tx failed";
    return {
      attestationPda,
      attestationTx: null,
      degradedReason: msg,
    };
  }
}
