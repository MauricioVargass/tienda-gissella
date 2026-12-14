# Gissell Store

Tienda online de ropa (mujer, hombre, niños) con:

- **Catálogo público**: categorías, buscador, fotos, tallas con stock.
- **Carrito que termina en WhatsApp**: el cliente elige varias prendas y toca *Pedir por WhatsApp*. A la tienda le llega la lista con tallas, precios, total y el link de cada prenda.
- **Sin pasarela de pago**: se cobra por Yape / Plin / efectivo, conversando por WhatsApp.
- **Panel para la dueña** (`/admin.html`): subir productos con fotos desde el celular, editar precios y tallas, y **registrar cada venta** (cliente, celular, prendas, cómo pagó). Al registrarla, el stock baja solo; si se anula, vuelve.
- **Resumen para decidir qué comprar**: ventas por mes, lo más vendido, tallas que más salen, ventas por categoría, qué reponer, qué no volver a comprar (prendas que llevan tiempo sin venderse) y mejores clientes.
- **Libro de Reclamaciones Virtual** (`/libro-reclamaciones.html`), con constancia imprimible y pestaña *Reclamos* en el panel para responder dentro del plazo.
- **Páginas legales**: política de privacidad y de cambios y devoluciones. El RUC, la razón social y el domicilio fiscal se configuran en `js/config.js` y aparecen en el pie de página.
- **Historial de ventas** por mes, con buscador por cliente o celular, y resumen de lo vendido en el mes.

Es HTML + CSS + JavaScript puro (sin instalar nada). Los datos y fotos se guardan en **Supabase** (gratis).

---

## 1. Probarla en tu PC (modo demo)

Sin configurar nada, la web funciona en **modo demo** (guarda todo en el navegador):

```powershell
cd C:\Users\Usuario\Downloads\WebGissella
python -m http.server 8080
```

Abre http://localhost:8080/?demo (tienda) y luego http://localhost:8080/admin.html (panel, contraseña `demo`).
Sin `?demo`, la web local usa la base de datos real configurada en `js/config.js`.

## 2. Crear la base de datos (Supabase, gratis)

1. Entra a https://supabase.com → **Start your project** → crea un proyecto (región: *South America (São Paulo)*).
2. Ve a **SQL Editor → New query**, pega todo el archivo `supabase/schema.sql` (ya incluye las ventas).
   **Antes de ejecutar**, cambia en la última línea `CORREO_DE_TU_MAMA@gmail.com` por el correo de tu mamá. Pulsa **Run**.
3. Ve a **Authentication → Users → Add user → Create new user**: ese mismo correo + una contraseña. Marca *Auto Confirm User*.
4. Ve a **Authentication → Sign In / Providers** y **desactiva "Allow new users to sign up"** (así nadie más puede crear cuentas).
5. Ve a **Project Settings → API** y copia **Project URL** y la clave **anon public**.
6. Pégalas en `js/config.js`:

```js
supabaseUrl: "https://xxxxxxxx.supabase.co",
supabaseAnonKey: "eyJhbGciOi...",
```

> La clave *anon* es pública por diseño (va en el navegador). La seguridad la dan las reglas del `schema.sql`: solo el correo administrador puede crear/editar productos y ver pedidos. **Nunca** pongas la clave `service_role` en la web.

## 3. Personalizar

Todo está en `js/config.js`: nombre de la tienda, número de WhatsApp, datos de Yape/Plin/cuenta bancaria, categorías, dirección, redes sociales.
Si cambias las horas de reserva, cámbialas también en `supabase/schema.sql` (`horas_reserva`) y vuelve a ejecutar esa función.

## 4. Subir a GitHub

```powershell
cd C:\Users\Usuario\Downloads\WebGissella
git init
git add .
git commit -m "Gissell Store"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/tienda-gissella.git
git push -u origin main
```

## 5. Publicar (hosting gratis)

Cualquiera sirve, porque es una web estática:

- **Netlify** (recomendado): netlify.com → *Add new site → Import from Git* → elige el repositorio → *Deploy*. No hay que poner comando de build.
- **Vercel**: vercel.com → *Add New → Project* → importa el repositorio → *Deploy*.
- **GitHub Pages**: en el repositorio → *Settings → Pages* → *Branch: main / root*.

Después puedes conectar un dominio propio (ej. `gissella.pe` o `.com`, ~S/ 40–120 al año).

## Uso diario (para tu mamá)

1. Entrar a `gissellstore.netlify.app/admin.html` (guárdalo en el celular como acceso directo).
2. **+ Nuevo producto** → subir fotos, nombre, precio, tallas con cantidades → **Guardar**.
3. Los clientes escriben por WhatsApp con la lista de lo que quieren.
4. Cuando se concreta la venta → botón **Vender** del producto (o **Ventas → + Registrar venta**): nombre, celular, prendas, talla, cantidad y precio (se puede cambiar si hizo descuento) → **Guardar venta**. El stock baja solo y, si llega a 0, la prenda sale como *Agotado* en la tienda.
5. Si un cliente devuelve algo → en **Ventas**, **Anular venta** y el stock vuelve.

## Si más adelante quieres cobro con tarjeta

Se puede añadir un botón de pago de Mercado Pago, Culqi o Izipay. No cobran mensualidad, pero sí una comisión por cada venta (aprox. 3.5–4.5 % + IGV) y piden RUC para la cuenta de negocio.

## Estructura

```
index.html          tienda pública
admin.html          panel de la dueña
css/styles.css      estilos de la tienda
css/admin.css       estilos del panel
js/config.js        ← configuración (lo único que se edita)
js/data.js          conexión con Supabase / modo demo
js/tienda.js        lógica de la tienda
js/admin.js         lógica del panel
js/resumen.js       pestaña Resumen (dashboard)
supabase/schema.sql base de datos completa (para un proyecto nuevo)
supabase/ventas.sql actualización: registro de ventas
supabase/reclamos.sql actualización: libro de reclamaciones
libro-reclamaciones.html, privacidad.html, cambios.html  páginas legales
_headers            cabeceras de seguridad para Netlify
```
