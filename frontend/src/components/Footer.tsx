import { MapPin, Clock, CreditCard, MessageCircle } from 'lucide-react';
import { STORE_WHATSAPP } from '../lib/api';

export function Footer() {
  const cleanPhone = STORE_WHATSAPP.replace(/\D/g, '');

  return (
    <footer id="reglas-despacho" className="mt-16 border-t border-sage-200 bg-sand/70">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sage-500 text-sm text-white">
              🐾
            </span>
            <h3 className="text-base font-extrabold text-ink">Patitas & Nutrición Chile</h3>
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
              'Hola Patitas & Nutrición, necesito asesoría nutricional para mi mascota 🐾'
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-sage-600"
          >
            <MessageCircle className="h-4 w-4" />
            Hablar por WhatsApp
          </a>
        </div>
      </div>

      <div className="border-t border-sage-200/80 py-4 text-center text-xs text-ink/60">
        © {new Date().getFullYear()} Patitas & Nutrición SpA · Santiago, Chile.
      </div>
    </footer>
  );
}
