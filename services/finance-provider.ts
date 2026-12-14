import { FinanceCharge, PaymentMethod, formatBRL, formatDateBR } from "@/services/finance-logic";

/**
 * Ponto de extensão para cobrança automática (Pix dinâmico, cartão recorrente).
 *
 * Hoje só existe o provedor "manual": o personal cobra pelo WhatsApp e marca como pago.
 * NENHUM gateway está integrado e nenhuma chave/conta foi criada (exige autorização do dono).
 *
 * Regras para um provedor real no futuro:
 * - Chaves secretas e criação de cobrança SEMPRE no backend; o app só recebe link/QR.
 * - Confirmação de pagamento por webhook no backend com verificação de assinatura
 *   e idempotência pelo id do evento; o app nunca marca "pago" sozinho a partir do cliente.
 * - Usar `charge.id` (determinístico: planId:vencimento) como chave de idempotência.
 * - Só modo sandbox até autorização explícita.
 */

export type ProviderChargeResult =
  | { mode: "manual"; instructions: string }
  | { mode: "link"; url: string; externalRef: string }
  | { mode: "pix_qr"; copyPaste: string; qrImageUrl?: string; externalRef: string; expiresAt?: string };

export type ProviderPaymentStatus = "pending" | "paid" | "failed" | "cancelled" | "unknown";

export interface PaymentProvider {
  readonly id: string;
  readonly label: string;
  /** true quando o provedor confirma pagamento sozinho (webhook no backend). */
  readonly automatic: boolean;
  readonly methods: PaymentMethod[];
  createCharge(charge: FinanceCharge, ctx: { pixKey: string }): Promise<ProviderChargeResult>;
  getStatus(charge: FinanceCharge): Promise<ProviderPaymentStatus>;
  cancel?(charge: FinanceCharge): Promise<void>;
}

export const manualProvider: PaymentProvider = {
  id: "manual",
  label: "Manual (WhatsApp + marcar pago)",
  automatic: false,
  methods: ["pix", "card", "cash", "transfer"],
  async createCharge(charge, ctx) {
    const pix = ctx.pixKey ? ` Chave Pix: ${ctx.pixKey}.` : "";
    return {
      mode: "manual",
      instructions: `${formatBRL(charge.amountCents)} com vencimento em ${formatDateBR(charge.dueDate)}.${pix}`,
    };
  },
  async getStatus(charge) {
    if (charge.cancelledAt) return "cancelled";
    return charge.paidAt ? "paid" : "pending";
  },
};

let active: PaymentProvider = manualProvider;

export function getPaymentProvider(): PaymentProvider {
  return active;
}

/** Para uso futuro (ex.: provedor sandbox). Nenhum provedor real registrado. */
export function setPaymentProvider(provider: PaymentProvider) {
  active = provider;
}
