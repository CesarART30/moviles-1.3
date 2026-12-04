# Práctica: API REST en Laravel consumida desde React Native

Proyecto aparte de Inventrex con dos partes:

- `api/`: Laravel 12 con la ruta `GET /api/solicitudes`, que devuelve seis solicitudes con `id`, `asunto` y `estado`.
- `app/`: app de Expo con la pantalla `src/screens/SolicitudesAPI.jsx`, que consulta la API con `fetch()` y `useEffect` y muestra los registros en un `FlatList`, con carga, error y reintento.

El informe está en `Claude outputs/Informe_API_Laravel.docx` y las capturas en `capturas/`.

## Requisitos

- PHP 8.2 o superior y Composer.
- Node.js 20 o superior.
- Expo Go en el celular, en la misma red Wi-Fi que la PC, o un navegador.

## 1. Levantar la API

```bash
cd practica-api-laravel/api
composer install
copy .env.example .env        # en Linux o macOS: cp .env.example .env
php artisan key:generate
php artisan serve --host=0.0.0.0 --port=8000
```

Abre `http://localhost:8000/api/solicitudes` en el navegador o en Postman: debe responder `200` con las seis solicitudes en JSON.

También puedes comprobarla con `php artisan test`: `tests/Feature/SolicitudesApiTest.php` verifica el código 200 y las seis solicitudes.

`--host=0.0.0.0` permite que el celular llegue a la PC. Si Windows pregunta por el firewall, permite el acceso de PHP en redes privadas.

## 2. Ejecutar la app

```bash
cd practica-api-laravel/app
npm install
npx expo start
```

Escanea el QR con Expo Go o presiona `w` para abrirla en el navegador. La app toma la IP de la PC desde Expo, así que no hace falta escribirla. Si usas `--tunnel`, cambia `HOST` en `SolicitudesAPI.jsx` por la IP de tu PC.

## 3. Simular la falla de conexión

1. Con la lista en pantalla, detén Laravel con `Ctrl + C`.
2. Toca **Actualizar**: aparece el mensaje de error con el botón **Reintentar**.
3. Vuelve a ejecutar `php artisan serve --host=0.0.0.0 --port=8000` y toca **Reintentar**: la lista vuelve a cargarse.

La API no usa base de datos ni credenciales: el archivo `.env` queda fuera del repositorio.
