# Patitas & Nutrición — E-Commerce de Alimento para Mascotas (Chile)

Plataforma full-stack para venta de alimento para perros y gatos en Chile, con entregas programadas Lunes/Miércoles/Viernes (corte estricto 14:00 hrs `America/Santiago`), suscripciones mensuales con descuento, integración oficial con **Transbank Webpay Plus**, transferencia bancaria, pago contra entrega (efectivo/POS) y billeteras digitales.

## Estructura del Monorepo

- `backend/` — API REST en **Java 21 + Spring Boot 3.4.4 + Spring Data JPA + Spring Security (JWT) + PostgreSQL + Transbank SDK**.
- `frontend/` — SPA en **React 18 + TypeScript (`strict: true`) + Vite + Tailwind CSS + Zustand + Axios**.
- `docker-compose.yml` — PostgreSQL 16 (con `schema.sql` inicializado automáticamente) y perfil opcional `full` para levantar todo el stack.

## Inicio Rápido (Desarrollo Local)

### 1. Levantar PostgreSQL
```bash
docker compose up -d
```

### 2. Iniciar Backend (Spring Boot)
```bash
cd backend
./mvnw spring-boot:run
```
*(En Windows PowerShell: `.\mvnw.cmd spring-boot:run`)*

La API quedará disponible en `http://localhost:8080/api/v1` y sembrará automáticamente usuarios de demostración y catálogo inicial.

### 3. Iniciar Frontend (Vite + React)
```bash
cd frontend
npm install
npm run dev
```
La aplicación web quedará disponible en `http://localhost:5173`.

### Levantar todo con Docker Compose
```bash
docker compose --profile full up --build
```

## Credenciales de Demostración (Seed)

- **Administrador:** `admin@patitascl.cl` / `Admin123!`
- **Cliente:** `cliente@patitascl.cl` / `Cliente123!`

## Flujo Transbank Webpay Plus (Ambiente TEST)

- Variables configurables en `.env` (`WEBPAY_ENV=TEST`, `WEBPAY_COMMERCE_CODE=597055555532`, `WEBPAY_API_KEY=...`).
- Al pagar con Webpay Plus en el checkout, el backend invoca `WebpayPlus.Transaction.create(...)` y el frontend envía un formulario HTML POST oculto con `token_ws` hacia Transbank.
- Transbank redirige a `/api/v1/payments/webpay/return`, que reenvía los parámetros al frontend `/checkout/webpay-return` para ejecutar `POST /api/v1/payments/webpay/commit`, validar `responseCode == 0`, confirmar la orden y descontar stock transaccionalmente.

## Reglas de Despacho y Corte Horario

- **Despacho a domicilio (`DELIVERY`):** solo **Lunes, Miércoles y Viernes** de `10:00 a 18:00 hrs` en Región Metropolitana.
- **Corte horario (`America/Santiago`):** pedidos antes de las **14:00 hrs** en un día de reparto habilitan despacho ese mismo día; desde las **14:00 hrs** en adelante ese día se bloquea automáticamente y pasa al siguiente día de reparto.
- **Retiro en tienda (`STORE_PICKUP`):** sin restricción de Lunes/Miércoles/Viernes y costo `$0`.
