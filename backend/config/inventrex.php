<?php

// Ajustes propios de Inventrex (variables de entorno, ver .env.example).
return [
    // Horas que dura el token de la sesión.
    'token_horas' => (int) env('TOKEN_HORAS', 12),

    // Carpeta donde se guardan las fotos de evidencia de los reportes.
    'fotos_dir' => env('FOTOS_DIR', storage_path('app/fotos')),

    // Si está vacía, cada respuesta arma la URL de las fotos con el host de la petición
    // (útil con la IP de la PC en la misma red Wi-Fi).
    'url_publica' => env('URL_PUBLICA', ''),

    // Siembra los datos de ejemplo al arrancar si la base no tiene usuarios.
    'sembrar_al_iniciar' => filter_var(env('SEMBRAR_AL_INICIAR', true), FILTER_VALIDATE_BOOLEAN),
];
