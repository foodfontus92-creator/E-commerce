import { useEffect, useState } from 'react';
import { Calendar, Clock, AlertCircle } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import type { DeliverySlotsResponse } from '../types/api';

interface DeliverySlotPickerProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  deliveryDaysOfWeek?: string;
}

function getIsoDayOfWeekFromIsoDate(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

export function DeliverySlotPicker({
  selectedDate,
  onSelectDate,
  deliveryDaysOfWeek,
}: DeliverySlotPickerProps) {
  const [data, setData] = useState<DeliverySlotsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const allowedDays = deliveryDaysOfWeek
    ? new Set(
        deliveryDaysOfWeek
          .split(',')
          .map((d) => Number(d.trim()))
          .filter((d) => d >= 1 && d <= 7)
      )
    : null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get<DeliverySlotsResponse>('/delivery-slots')
      .then((res) => {
        if (!active) return;
        const filteredSlots =
          allowedDays && allowedDays.size > 0
            ? res.data.slots.filter((s) => allowedDays.has(getIsoDayOfWeekFromIsoDate(s.date)))
            : res.data.slots;
        const normalizedData: DeliverySlotsResponse = {
          ...res.data,
          slots: filteredSlots,
        };
        setData(normalizedData);
        setError(null);
        const firstAvailable = filteredSlots.find((s) => s.remainingSlots > 0);
        if (firstAvailable && !filteredSlots.some((s) => s.date === selectedDate)) {
          onSelectDate(firstAvailable.date);
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'No pudimos cargar las fechas de reparto.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onSelectDate, selectedDate, deliveryDaysOfWeek]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-sage-200 bg-white p-4 text-xs text-ink/60">
        Calculando próximos cupos de despacho en hora de Santiago...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error ?? 'Error al obtener fechas de reparto.'}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs ${
          data.sameDayCutoffPassed
            ? 'border-terracotta-200 bg-terracotta-50 text-terracotta-600'
            : 'border-sage-200 bg-sage-50 text-sage-700'
        }`}
      >
        <Clock className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-bold">Regla de corte horario (14:00 hrs Chile)</p>
          <p className="mt-0.5 leading-relaxed">{data.ruleSummary}</p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {data.slots.map((slot) => {
          const isSelected = selectedDate === slot.date;
          const full = slot.remainingSlots <= 0;

          return (
            <button
              key={slot.date}
              type="button"
              disabled={full}
              onClick={() => onSelectDate(slot.date)}
              className={`flex flex-col rounded-2xl border p-3.5 text-left transition ${
                full
                  ? 'cursor-not-allowed border-gray-200 bg-gray-100 opacity-60'
                  : isSelected
                  ? 'border-sage-600 bg-sage-500 text-white shadow-sm'
                  : 'border-sage-200 bg-white text-ink hover:border-sage-500'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                  <Calendar className="h-3.5 w-3.5" />
                  {slot.labelEs}
                </span>
                {slot.sameDay && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isSelected
                        ? 'bg-terracotta-500 text-white'
                        : 'bg-terracotta-100 text-terracotta-600'
                    }`}
                  >
                    Sale hoy
                  </span>
                )}
              </div>
              <div
                className={`mt-1.5 flex items-center justify-between text-[11px] ${
                  isSelected ? 'text-sage-100' : 'text-ink/65'
                }`}
              >
                <span>Ventana: {slot.timeWindow} hrs</span>
                <span className="font-semibold">
                  {full ? 'Sin cupos' : `${slot.remainingSlots} cupos`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
