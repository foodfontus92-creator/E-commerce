import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CreditCard,
  FileText,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Truck,
} from 'lucide-react';
import { STORE_WHATSAPP } from '../lib/api';
import { normalizeWhatsappDigits } from '../lib/tenant';
import { useTenantStore } from '../store/useTenantStore';

export function StorePoliciesPage() {
  const location = useLocation();
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);
  const primaryColor = useTenantStore((s) => s.primaryColor) || '#4A6B5D';

  const cleanPhone = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  const displayPhone = whatsappNumber?.trim() || `+${cleanPhone}`;

  useEffect(() => {
    document.title = `Políticas Comerciales · ${storeName}`;
  }, [storeName]);

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.slice(1);
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Cabecera */}
      <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-xs sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-100 px-3 py-1 text-xs font-extrabold text-sage-700">
          <FileText className="h-3.5 w-3.5" />
          Políticas Comerciales y Condiciones de Compra
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Políticas de {storeName}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/75">
          Información transparente sobre despachos, resguardo de cadena de frío para dieta BARF,
          cambios y devoluciones conforme a la normativa chilena del consumidor (SERNAC) y medios de
          pago habilitados.
        </p>

        {/* Navegación rápida de secciones */}
        <div className="mt-5 flex flex-wrap gap-2">
          <a
            href="#despachos"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-oat px-3.5 py-2 text-xs font-bold text-ink transition hover:border-sage-400"
          >
            <Truck className="h-3.5 w-3.5 text-sage-600" />
            Despachos y Cobertura
          </a>
          <a
            href="#congelados"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-oat px-3.5 py-2 text-xs font-bold text-ink transition hover:border-sage-400"
          >
            <Snowflake className="h-3.5 w-3.5 text-sky-600" />
            Congelados (BARF) y Frío
          </a>
          <a
            href="#devoluciones"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-oat px-3.5 py-2 text-xs font-bold text-ink transition hover:border-sage-400"
          >
            <RotateCcw className="h-3.5 w-3.5 text-terracotta-500" />
            Cambios y Devoluciones
          </a>
          <a
            href="#pagos"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-oat px-3.5 py-2 text-xs font-bold text-ink transition hover:border-sage-400"
          >
            <CreditCard className="h-3.5 w-3.5 text-sage-600" />
            Medios de Pago y Boleta
          </a>
        </div>
      </div>

      {/* Contenido de Políticas */}
      <div className="mt-6 space-y-5">
        <section
          id="despachos"
          className="scroll-mt-28 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs sm:p-7"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage-100 text-sage-700">
              <Truck className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-ink">1. Despachos y Cobertura</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">
            En <strong>{storeName}</strong> realizamos entregas a domicilio en las comunas habilitadas
            dentro de las ventanas horarias seleccionadas directamente en el checkout (
            <strong>10:00–14:00</strong>, <strong>14:00–18:00</strong> o{' '}
            <strong>18:00–21:00</strong>).
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink/75">
            <li>
              Para sacos pesados (formatos de <strong>10 kg a 20 kg</strong>), la entrega se realiza en
              puerta principal de casa o conserjería de edificio/condominio.
            </li>
            <li>
              El costo de despacho aplicable según comuna o monto mínimo de envío gratis se informa de
              manera visible antes de confirmar y pagar el pedido.
            </li>
          </ul>
        </section>

        <section
          id="congelados"
          className="scroll-mt-28 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs sm:p-7"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
              <Snowflake className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-ink">
              2. Alimentos Congelados (Dieta BARF) y Cadena de Frío
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">
            Los productos congelados y dietas naturales BARF se despachan exclusivamente en comunas con
            reparto refrigerado/directo o mediante modalidad de retiro en tienda para asegurar la
            estabilidad térmica del alimento.
          </p>
          <p className="mt-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs font-semibold leading-relaxed text-sky-900">
            El cliente debe recibir el pedido en el horario acordado y refrigerar o congelar el producto
            de inmediato tras la entrega para conservar intacta su calidad nutricional y sanitaria.
          </p>
        </section>

        <section
          id="devoluciones"
          className="scroll-mt-28 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs sm:p-7"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-terracotta-50 text-terracotta-600">
              <RotateCcw className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-ink">
              3. Cambios, Devoluciones y Garantía Legal (Chile)
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">
            Conforme a la Ley del Consumidor (SERNAC), los accesorios sin uso y en su empaque original
            cuentan con <strong>10 días</strong> para cambio o retracto y{' '}
            <strong>6 meses de garantía legal</strong> ante fallas de fabricación.
          </p>
          <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
            <strong>Restricción sanitaria en alimentos:</strong> Por seguridad sanitaria,{' '}
            <strong>
              no se aceptan cambios ni devoluciones en alimentos abiertos o productos congelados/BARF
            </strong>{' '}
            una vez entregados y verificada su cadena de frío, salvo defecto de origen o vencimiento.
          </div>
        </section>

        <section
          id="pagos"
          className="scroll-mt-28 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs sm:p-7"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CreditCard className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-ink">4. Medios de Pago y Comprobante</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">
            Todos los precios publicados en <strong>{storeName}</strong> están expresados en pesos
            chilenos (CLP) con <strong>IVA incluido</strong>.
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink/75">
            <li>
              Aceptamos <strong>Webpay Plus</strong> (tarjetas de débito y crédito Transbank),{' '}
              <strong>transferencia bancaria</strong> (sujeta a validación de comprobante) y{' '}
              <strong>pago contra entrega</strong> en efectivo o POS en comunas habilitadas.
            </li>
            <li>
              Emitimos <strong>boleta electrónica</strong> por defecto (o factura si se solicita con
              los datos tributarios en las notas o contacto del pedido).
            </li>
          </ul>
        </section>

        {/* Contacto directo de la tienda */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-sage-200 bg-sand/70 p-6 sm:flex-row sm:items-center">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sage-700">
              <ShieldCheck className="h-4 w-4" />
              Precios finales con IVA incluido · Compras protegidas
            </p>
            <h3 className="mt-1 text-base font-extrabold text-ink">
              ¿Dudas sobre cobertura, devoluciones o tu boleta en {storeName}?
            </h3>
            <p className="mt-1 text-xs text-ink/75">
              Escríbenos directamente a nuestro WhatsApp oficial <strong>{displayPhone}</strong> o
              visita nuestra sección de contacto.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                `Hola ${storeName}, tengo una consulta sobre las políticas de despacho o devoluciones.`
              )}`}
              target="_blank"
              rel="noreferrer"
              style={{ backgroundColor: primaryColor }}
              className="inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp {storeName}
            </a>
            <Link
              to="/contacto"
              className="rounded-2xl border border-sage-300 bg-white px-4 py-2.5 text-xs font-bold text-ink transition hover:bg-oat"
            >
              Ir a Contacto
            </Link>
            <Link
              to="/catalogo"
              className="rounded-2xl border border-sage-200 bg-oat px-4 py-2.5 text-xs font-bold text-ink/80 transition hover:bg-white"
            >
              Volver al catálogo
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
