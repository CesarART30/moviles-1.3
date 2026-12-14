<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Línea de la "actividad reciente" del Panel del administrador. */
class Actividad extends Model
{
    protected $table = 'actividad';

    public $timestamps = false;

    protected $fillable = ['texto', 'creado_en'];
}
