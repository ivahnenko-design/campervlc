export declare const ADS_PURCHASE_SEND_TO: string;

export interface PurchaseEvent {
  name: "purchase" | "conversion";
  params: Record<string, string | number | undefined>;
}

export declare function purchaseEvents(
  sessionId: string,
  booking: { amountPaid: number; totalWithIva?: number | null; promoCode?: string | null },
): PurchaseEvent[];
