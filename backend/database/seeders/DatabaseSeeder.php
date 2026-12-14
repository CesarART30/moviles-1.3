<?php

namespace Database\Seeders;

use App\Servicios\DatosEjemplo;
use App\Support\Reloj;
use Illuminate\Database\Seeder;

/** `php artisan db:seed`: deja la base con los datos de ejemplo de la demo (borra lo que haya). */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        DatosEjemplo::restablecer(Reloj::ahora());
    }
}
