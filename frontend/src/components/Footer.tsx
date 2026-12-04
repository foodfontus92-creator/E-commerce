import { MapPin, Clock, CreditCard, MessageCircle } from 'lucide-react';
import { STORE_WHATSAPP } from '../lib/api';
import { useTenantStore } from '../store/useTenantStore';
import { getStoreInitials, normalizeWhatsappDigits } from '../lib/tenant';

export function Footer() {
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const logoUrl = useTenantStore((s) => s.logoUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);
  const cleanPhone = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  const brandBgStyle = { backgroundColor: primaryColor || 'var(--color-primary)' };

  return (
    <footer id="reglas-despacho" className="mt-16 border-t border-sage-200 bg-sand/70">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={storeName}
                className="h-8 w-8 rounded-xl border border-sage-200 bg-white object-cover"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-xl text-xs font-extrabold text-white"
                style={brandBgStyle}
              >
                {getStoreInitials(storeName)}
              </span>
            )}
            <h3 className="text-base font-extrabold text-ink">{storeName}</h3>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink/75">
            Nutrición natural, súper premium y dieta BARF para perros y gatos en Santiago.
            Precios en pesos chilenos (CLP) con IVA incluido.
          </p>
        </div>

        <div className="space-y-2.5 text-sm text-ink/80">
          <h4 className="font-bold text-ink">Despachos y Retiro en Tienda</h4>
          <p className="flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
            <span>
              <strong>Reparto a domicilio:</strong> Lunes, Miércoles y Viernes de 10:00 a 18:00 hrs.
              Corte horario estricto a las <strong>14:00 hrs</strong> (hora de Santiago).
            </span>
          </p>
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-500" />
            <span>
              <strong>Retiro en tienda:</strong> Av. Providencia 1840, Local 4, Providencia. Sin restricción de días y costo $0.
            </span>
          </p>
        </div>

        <div className="space-y-3 text-sm text-ink/80">
          <h4 className="font-bold text-ink">Medios de Pago y Soporte</h4>
          <p className="flex items-start gap-2">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
            <span>
              Webpay Plus (Transbank Débito/Crédito), Transferencia Bancaria, Efectivo o Redcompra POS en entrega, Mach / Tenpo.
            </span>
          </p>
          <a
            href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
              `Hola ${storeName}, necesito asesoría nutricional para mi mascota 🐾`
            )}`}
            target="_blank"
            rel="noreferrer"
            style={brandBgStyle}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" />
            Hablar por WhatsApp
          </a>
        </div>
      </div>

      <div className="border-t border-sage-200/80 py-4 text-center text-xs text-ink/60">
        © {new Date().getFullYear()} {storeName} · Santiago, Chile.
      </div>
    </footer>
  );
}
