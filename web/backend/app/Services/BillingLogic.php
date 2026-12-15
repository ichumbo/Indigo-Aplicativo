<?php

namespace App\Services;

/**
 * Porte de services/finance-logic.ts (app do personal) para o backend.
 * Funções puras sobre strings "YYYY-MM-DD"; valores em centavos.
 *
 * Diferença intencional (correção): no app, um plano criado depois do dia de
 * vencimento só gerava cobrança no mês seguinte e a tela do mês ficava vazia.
 * Aqui a primeira cobrança recorrente vence na própria data de início
 * ("vence hoje"/atrasada), e as seguintes seguem o dia de vencimento.
 */
class BillingLogic
{
    public const PERIODICITIES = ['monthly', 'quarterly', 'semiannual', 'single', 'package'];

    public const METHODS = ['pix', 'card', 'cash', 'transfer'];

    private const PERIOD_MONTHS = ['monthly' => 1, 'quarterly' => 3, 'semiannual' => 6];

    public static function isRecurring(string $periodicity): bool
    {
        return isset(self::PERIOD_MONTHS[$periodicity]);
    }

    public static function daysInMonth(int $year, int $month1): int
    {
        return cal_days_in_month(CAL_GREGORIAN, $month1, $year);
    }

    /** Dia de vencimento ajustado ao mês (31 em fevereiro → 28/29). month1 = 1..12. */
    public static function dueDateIn(int $year, int $month1, int $dueDay): string
    {
        $day = min(max(1, $dueDay), self::daysInMonth($year, $month1));

        return sprintf('%04d-%02d-%02d', $year, $month1, $day);
    }

    public static function diffDays(string $a, string $b): int
    {
        return (int) round((strtotime($b.' 00:00:00 UTC') - strtotime($a.' 00:00:00 UTC')) / 86400);
    }

    public static function endOfMonth(string $dateKey): string
    {
        [$y, $m] = array_map('intval', explode('-', substr($dateKey, 0, 7)));

        return self::dueDateIn($y, $m, 31);
    }

    /**
     * Datas de vencimento do plano até $until (inclusive).
     *
     * @param  array{dueDay:int,periodicity:string,startDate:string}  $plan
     * @return array<int, string>
     */
    public static function planDueDates(array $plan, string $until): array
    {
        $start = $plan['startDate'];
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) {
            return [];
        }
        if (! self::isRecurring($plan['periodicity'])) {
            return $start <= $until ? [$start] : [];
        }
        $step = self::PERIOD_MONTHS[$plan['periodicity']];
        [$year, $month] = array_map('intval', explode('-', substr($start, 0, 7)));
        $out = [];

        $firstDue = self::dueDateIn($year, $month, $plan['dueDay']);
        if ($firstDue < $start) {
            // Correção: cobra o mês de início na data de início em vez de pular o mês.
            if ($start <= $until) {
                $out[] = $start;
            }
            $month += $step;
        }

        for ($guard = 0; $guard < 600; $guard++) {
            $year += intdiv($month - 1, 12);
            $month = (($month - 1) % 12) + 1;
            $due = self::dueDateIn($year, $month, $plan['dueDay']);
            if ($due > $until) {
                break;
            }
            $out[] = $due;
            $month += $step;
        }

        return $out;
    }

    public static function chargeId(string $planId, string $dueDate): string
    {
        return $planId.':'.$dueDate;
    }

    /**
     * Status de uma cobrança no dia $today.
     *
     * @return array{kind:string,days?:int,label:string}
     */
    public static function status(?string $dueDate, ?string $paidAt, ?string $cancelledAt, string $today): array
    {
        if ($cancelledAt) {
            return ['kind' => 'cancelled', 'label' => 'Cancelado'];
        }
        if ($paidAt) {
            [$y, $m, $d] = explode('-', $paidAt);

            return ['kind' => 'paid', 'label' => "Pago em {$d}/{$m}/{$y}"];
        }
        $d = self::diffDays($today, (string) $dueDate);
        if ($d < 0) {
            return ['kind' => 'overdue', 'days' => -$d, 'label' => -$d === 1 ? 'Em atraso há 1 dia' : 'Em atraso há '.(-$d).' dias'];
        }
        if ($d === 0) {
            return ['kind' => 'due_today', 'label' => 'Vence hoje'];
        }

        return ['kind' => 'upcoming', 'days' => $d, 'label' => $d === 1 ? 'Vence amanhã' : "Vence em {$d} dias"];
    }

    public static function shiftMonth(string $month, int $delta): string
    {
        [$y, $m] = array_map('intval', explode('-', $month));
        $total = $y * 12 + ($m - 1) + $delta;

        return sprintf('%04d-%02d', intdiv($total, 12), ($total % 12) + 1);
    }
}
