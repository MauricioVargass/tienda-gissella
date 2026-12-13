# Tienda Gissella

Tienda online de ropa (mujer, hombre, niños) con:

- **Catálogo público**: categorías, buscador, fotos, tallas con stock.
- **Carrito** y dos formas de pedir: **Separar** (se guarda 48 h) o **Comprar ahora**.
- **Sin pasarela de pago**: el cliente paga por Yape / Plin / transferencia / efectivo y confirma por WhatsApp con su código de pedido.
- **Stock real**: al separar, la prenda se descuenta para que nadie más la compre. Si en 48 h no se paga, vuelve sola a la tienda.
- **Panel para la dueña** (`/admin.html`): subir productos con fotos desde el celular, editar precios y tallas, ver pedidos, marcarlos como pagados / entregados / cancelados.

Es HTML + CSS + JavaScript puro (sin instalar nada). Los datos y fotos se guardan en **Supabase** (gratis).

---

## 1. Probarla en tu PC (modo demo)

Sin configurar nada, la web funciona en **modo demo** (guarda todo en el navegador):

```powershell
cd C:\Users\Usuario\Downloads\WebGissella
python -m http.server 8080
```

Abre http://localhost:8080 (tienda) y http://localhost:8080/admin.html (panel, contraseña `demo`).

## 2. Crear la base de datos (Supabase, gratis)

1. Entra a https://supabase.com → **Start your project** → crea un proyecto (región: *South America (São Paulo)*).
2. Ve a **SQL Editor → New query**, pega todo el archivo `supabase/schema.sql`.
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
git commit -m "Tienda Gissella"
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

1. Entrar a `tu-web.com/admin.html` (guárdalo en el celular como acceso directo).
2. **+ Nuevo producto** → subir fotos, nombre, precio, tallas con cantidades → **Guardar**.
3. Cuando llegue un pedido: aparece en **Pedidos → Por atender** y el cliente le escribe por WhatsApp con su código.
4. Al recibir el pago → **Marcar pagado**. Al entregar → **Marcar entregado**.
   Si el cliente se arrepiente → **Cancelar y devolver stock**.
5. Las separaciones no pagadas en 48 h se cancelan solas y las prendas vuelven a la tienda.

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
supabase/schema.sql base de datos, reglas de seguridad y funciones
```
