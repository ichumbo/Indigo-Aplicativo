const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const root = process.cwd();
const outDir = path.join(os.tmpdir(), "dragoncorp-finance-tests");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["tsc", "--outDir", outDir, "--module", "commonjs", "--target", "ES2020", "--skipLibCheck", path.join(root, "services", "finance-logic.ts")], { cwd: root, stdio: "inherit" });
const F = require(path.join(outDir, "finance-logic.js"));

const plan = (over = {}) => ({
  id: "p1", trainerId: "t1", studentId: "s1", studentName: "Ana Souza", amountCents: 25000,
  dueDay: 10, periodicity: "monthly", startDate: "2026-09-01", status: "active",
  createdAt: "2026-09-01", updatedAt: "2026-09-01", ...over,
});

test("BRL: formata e interpreta", () => {
  assert.equal(F.formatBRL(123456), "R$ 1.234,56");
  assert.equal(F.formatBRL(5), "R$ 0,05");
  assert.equal(F.formatBRL(100000000), "R$ 1.000.000,00");
  assert.equal(F.parseBRL("1.234,56"), 123456);
  assert.equal(F.parseBRL("R$ 250"), 25000);
  assert.equal(F.parseBRL("99.9"), 9990);
  assert.equal(F.parseBRL("1.500"), 150000);
  assert.equal(F.parseBRL("abc"), null);
  assert.equal(F.parseBRL(""), null);
});

test("geração mensal até o fim do mês atual, idempotente", () => {
  const p = plan();
  const first = F.generateCharges(p, [], "2026-12-14");
  assert.deepEqual(first.map((c) => c.dueDate), ["2026-09-10", "2026-10-10", "2026-11-10", "2026-12-10"]);
  assert.equal(F.generateCharges(p, first, "2026-12-14").length, 0);
  const paid = first.map((c, i) => (i === 0 ? F.markPaid(c, "pix", "2026-09-10") : c));
  const synced = F.syncAllCharges([p], paid, "2027-01-02");
  assert.equal(synced.length, 5);
  assert.equal(synced[0].paidAt, "2026-09-10", "não altera paga");
});

test("início depois do vencimento do mês empurra para o mês seguinte", () => {
  assert.deepEqual(F.planDueDates(plan({ startDate: "2026-09-15" }), "2026-11-30"), ["2026-10-10", "2026-11-10"]);
});

test("dia 31 em fevereiro, abril e ano bissexto", () => {
  const p = plan({ dueDay: 31, startDate: "2027-01-01" });
  assert.deepEqual(F.planDueDates(p, "2027-04-30"), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.deepEqual(F.planDueDates(plan({ dueDay: 30, startDate: "2028-02-01" }), "2028-02-29"), ["2028-02-29"]);
});

test("virada de ano e trimestral/semestral", () => {
  assert.deepEqual(F.planDueDates(plan({ periodicity: "quarterly", startDate: "2026-11-01", dueDay: 5 }), "2027-08-31"), ["2026-11-05", "2027-02-05", "2027-05-05", "2027-08-05"]);
  assert.deepEqual(F.planDueDates(plan({ periodicity: "semiannual", startDate: "2026-12-01", dueDay: 1 }), "2027-12-31"), ["2026-12-01", "2027-06-01", "2027-12-01"]);
  assert.equal(F.shiftMonth("2026-12", 1), "2027-01");
  assert.equal(F.shiftMonth("2027-01", -1), "2026-12");
});

test("avulso/pacote geram uma cobrança; pausado não gera", () => {
  assert.equal(F.generateCharges(plan({ periodicity: "single", startDate: "2026-12-20" }), [], "2026-12-14").length, 1);
  assert.equal(F.generateCharges(plan({ periodicity: "package", startDate: "2027-01-20" }), [], "2026-12-14").length, 0);
  assert.equal(F.generateCharges(plan({ status: "paused" }), [], "2026-12-14").length, 0);
});

test("status: a vencer, hoje, atraso, pago, cancelado + desfazer", () => {
  const c = F.generateCharges(plan(), [], "2026-12-14").at(-1); // 10/12
  assert.deepEqual(F.chargeStatus(c, "2026-12-14"), { kind: "overdue", days: 4 });
  assert.deepEqual(F.chargeStatus(c, "2026-12-10"), { kind: "due_today" });
  assert.deepEqual(F.chargeStatus(c, "2026-12-07"), { kind: "upcoming", days: 3 });
  const paid = F.markPaid(c, "cash", "2026-12-14");
  assert.equal(F.chargeStatus(paid, "2026-12-14").kind, "paid");
  assert.equal(F.statusLabel(F.chargeStatus(paid, "2026-12-14")), "Pago em 14/12/2026 · Dinheiro");
  assert.equal(F.chargeStatus(F.undoPaid(paid), "2026-12-14").kind, "overdue");
  assert.equal(F.chargeStatus(F.cancelCharge(c, "2026-12-14"), "2026-12-14").kind, "cancelled");
  assert.equal(F.chargeStatus(F.restoreCharge(F.cancelCharge(c, "x")), "2026-12-14").kind, "overdue");
  // atraso atravessando março (DST-safe)
  assert.equal(F.diffDays("2027-02-28", "2027-03-01"), 1);
  assert.equal(F.diffDays("2026-12-31", "2027-01-01"), 1);
});

test("resumo do mês e faturamento 6 meses", () => {
  const p1 = plan();
  const p2 = plan({ id: "p2", studentId: "s2", studentName: "Bruno", amountCents: 30000, dueDay: 20 });
  let charges = F.syncAllCharges([p1, p2], [], "2026-12-14");
  charges = charges.map((c) => {
    if (c.dueDate === "2026-11-10") return F.markPaid(c, "pix", "2026-11-09");
    if (c.dueDate === "2026-11-20") return F.markPaid(c, "pix", "2026-12-02"); // pago atrasado: entra em dezembro
    if (c.dueDate === "2026-10-10") return F.cancelCharge(c, "2026-10-01");
    return c;
  });
  const dec = F.monthSummary(charges, "2026-12", "2026-12-14");
  assert.equal(dec.receivedCents, 30000);
  assert.equal(dec.expectedCents, 55000);
  assert.equal(dec.overdueCents, 25000);
  assert.equal(dec.overdueCount, 1);
  assert.equal(dec.upcomingCount, 1);
  const hist = F.revenueHistory(charges, "2026-12", 6);
  assert.deepEqual(hist.map((h) => h.month), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(hist.map((h) => h.receivedCents), [0, 0, 0, 0, 25000, 30000]);
  assert.equal(hist[5].ratio, 1);
  assert.equal(hist[0].ratio, 0);
  const overdue = F.chargesForMonth(charges, "2026-12", "overdue", "2026-12-14");
  assert.deepEqual(overdue.map((c) => c.studentName), ["Ana Souza"]);
  assert.equal(F.chargesForMonth(charges, "2026-12", "all", "2026-12-14")[0].dueDate, "2026-12-10");
});

test("badge do aluno", () => {
  const p = plan();
  const charges = F.generateCharges(p, [], "2026-12-14").map((c) => (c.dueDate < "2026-12-01" ? F.markPaid(c, "pix", c.dueDate) : c));
  assert.deepEqual(F.studentFinanceState("s1", [p], charges, "2026-12-14"), { kind: "overdue", days: 4, amountCents: 25000 });
  assert.deepEqual(F.studentFinanceState("s1", [p], charges, "2026-12-10"), { kind: "due_today", amountCents: 25000 });
  assert.equal(F.studentFinanceState("sX", [p], charges, "2026-12-14").kind, "none");
});

test("mensagem e link do WhatsApp", () => {
  const msg = F.buildChargeMessage(F.DEFAULT_MESSAGE_TEMPLATE, { nome: "Ana Souza", valor: "R$ 250,00", vencimento: "10/12/2026", pix: "ana@pix.com" });
  assert.match(msg, /^Oi, Ana!/);
  assert.match(msg, /R\$ 250,00/);
  assert.match(msg, /ana@pix\.com/);
  assert.equal(F.normalizeWhatsappPhone("(11) 98765-4321"), "5511987654321");
  assert.equal(F.normalizeWhatsappPhone("123"), null);
  assert.equal(F.whatsappUrl("11987654321", "a b"), "https://wa.me/5511987654321?text=a%20b");
  assert.equal(F.whatsappUrl(undefined, "x"), "https://wa.me/?text=x");
});

test("lembretes locais do personal", () => {
  const p = plan();
  const charges = F.generateCharges(p, [], "2026-12-14", "2027-01-31");
  const now = new Date(2026, 11, 14, 10, 0);
  const off = F.planFinanceReminders(charges, { enabled: false, dueToday: true, overdue: true, hour: 9, minute: 0 }, now);
  assert.equal(off.length, 0);
  const items = F.planFinanceReminders(charges, { enabled: true, dueToday: true, overdue: true, hour: 9, minute: 0 }, now);
  const overdue = items.find((i) => i.key === "overdue");
  assert.ok(overdue);
  assert.equal(overdue.date.getDate(), 15, "9h já passou: amanhã");
  assert.ok(items.some((i) => i.key === "due_2027-01-10"));
});
