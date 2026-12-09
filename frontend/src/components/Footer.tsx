import { Link } from 'react-router-dom';
import { ShieldCheck, CreditCard, MessageCircle } from 'lucide-react';
import { STORE_WHATSAPP } from '../lib/api';
import { useTenantStore } from '../store/useTenantStore';
import { getStoreInitials, normalizeWhatsappDigits } from '../lib/tenant';

export function Footer() {
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const tagline = useTenantStore((s) => s.tagline);
  const logoUrl = useTenantStore((s) => s.logoUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);
  const returnPolicy = useTenantStore((s) => s.returnPolicy);
  const cleanPhone = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  const brandBgStyle = { backgroundColor: primaryColor || 'var(--color-primary)' };

  return (
    <footer id="store-info" className="mt-16 border-t border-sage-200 bg-sand/70">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            {logoUrl ? (
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-sage-200 bg-white shadow-xs">
                <img
                  src={logoUrl}
                  alt={storeName}
                  className="h-full w-full object-contain"
                />
              </div>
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
            {tagline
              ? `${tagline}. Compra online segura con precios en pesos chilenos (CLP) con IVA incluido.`
              : 'Comercio electrónico oficial en Chile. Precios expresados en pesos chilenos (CLP) con IVA incluido.'}
          </p>
        </div>

        <div className="space-y-2.5 text-sm text-ink/80">
          <h4 className="font-bold text-ink">Compra Segura y Despacho</h4>
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
            <span>
              <strong>Stock verificado en tiempo real:</strong> Confirmación inmediata y seguimiento de estado de tu orden.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-500" />
            <span>
              <strong>Medios de pago:</strong> Webpay Plus (Transbank Débito/Crédito), Transferencia Bancaria y pago en entrega.
            </span>
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs font-bold">
            <Link
              to="/politicas#despachos"
              className="text-sage-700 underline decoration-sage-300 underline-offset-2 hover:text-sage-600"
            >
              Políticas de Despacho y Cadena de Frío
            </Link>
            <Link
              to="/politicas#devoluciones"
              className="text-sage-700 underline decoration-sage-300 underline-offset-2 hover:text-sage-600"
            >
              Cambios y Devoluciones
            </Link>
          </div>
          {returnPolicy?.trim() && (
            <p className="rounded-xl border border-sage-200/80 bg-white/70 px-3 py-2 text-xs leading-relaxed text-ink/75 whitespace-pre-line">
              {returnPolicy.trim()}
            </p>
          )}
        </div>

        <div className="space-y-3 text-sm text-ink/80">
          <h4 className="font-bold text-ink">Atención al Cliente</h4>
          <p>
            ¿Tienes dudas sobre tu compra o disponibilidad de productos? Escríbenos directamente.
          </p>
          <a
            href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
              `Hola ${storeName}, necesito información sobre sus productos.`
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

      <div className="border-t border-sage-200/80 px-4 py-4 text-center text-xs text-ink/65">
        <p className="font-bold text-ink/80">
          Precios finales con IVA incluido · Compras protegidas
        </p>
        <p className="mt-1">
          © {new Date().getFullYear()} {storeName} · Todos los derechos reservados.
        </p>
      </div>
    </footer>
  );
}
