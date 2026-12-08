import { Link } from 'react-router-dom';
import { Clock, MapPin, MessageCircle, ShoppingBag, Truck } from 'lucide-react';
import { useTenantStore } from '../store/useTenantStore';
import { normalizeWhatsappDigits } from '../lib/tenant';

export function ContactPage() {
  const storeName = useTenantStore((s) => s.name) || 'Nuestra Tienda';
  const tagline = useTenantStore((s) => s.tagline);
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);
  const primaryColor = useTenantStore((s) => s.primaryColor) || 'var(--color-primary)';

  const cleanWhatsapp = normalizeWhatsappDigits(whatsappNumber, '');
  const whatsappUrl = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
        `Hola ${storeName}, quisiera hacer una consulta sobre mi pedido.`
      )}`
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-sage-200 bg-white p-8 shadow-sm sm:p-10">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-sage-700">
          <MessageCircle className="h-3.5 w-3.5" />
          Atención al Cliente
        </span>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          Contacto · {storeName}
        </h1>
        {tagline && <p className="mt-2 text-sm text-ink/70">{tagline}</p>}

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-sage-200 bg-oat p-5">
            <MessageCircle className="h-6 w-6 text-emerald-600" />
            <h2 className="mt-3 text-sm font-extrabold text-ink">WhatsApp Directo</h2>
            <p className="mt-1 text-xs text-ink/70">
              {whatsappNumber
                ? `Escríbenos directamente al ${whatsappNumber} para consultas de stock o despachos.`
                : 'Canales de mensajería habilitados según disponibilidad de tienda.'}
            </p>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Abrir WhatsApp
              </a>
            )}
          </div>

          <div className="rounded-2xl border border-sage-200 bg-oat p-5">
            <Truck className="h-6 w-6 text-sage-600" />
            <h2 className="mt-3 text-sm font-extrabold text-ink">Días de Despacho</h2>
            <p className="mt-1 text-xs text-ink/70">
              Reparto programado en Región Metropolitana los <strong>Lunes, Miércoles y Viernes</strong> (10:00 a 18:00 hrs).
            </p>
            <p className="mt-2 text-[11px] font-semibold text-ink/55">
              Corte de pedidos para despacho el mismo día: 14:00 hrs Santiago.
            </p>
          </div>

          <div className="rounded-2xl border border-sage-200 bg-oat p-5">
            <Clock className="h-6 w-6 text-terracotta-500" />
            <h2 className="mt-3 text-sm font-extrabold text-ink">Seguimiento de Pedidos</h2>
            <p className="mt-1 text-xs text-ink/70">
              Revisa el estado de tu pedido en tiempo real, boleta imprimible y datos del repartidor desde tu portal.
            </p>
            <Link
              to="/account"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-white px-4 py-2 text-xs font-bold text-ink hover:bg-sand"
            >
              <MapPin className="h-3.5 w-3.5 text-sage-600" />
              Ir a Mis Pedidos
            </Link>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-sage-100 pt-6">
          <p className="text-xs text-ink/60">
            ¿Buscas algún producto específico o formato mayorista?
          </p>
          <Link
            to="/catalogo"
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90"
          >
            <ShoppingBag className="h-4 w-4" />
            Explorar Catálogo
          </Link>
        </div>
      </div>
    </div>
  );
}
