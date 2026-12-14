<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Historial de ubicaciones: quién movió un producto, desde dónde y hacia dónde. */
class Asignacion extends Model
{
    protected $table = 'asignaciones';

    public $timestamps = false;

    protected $fillable = ['producto_id', 'desde', 'hasta', 'usuario_id', 'creado_en'];

    public function producto(): BelongsTo
    {
        return $this->belongsTo(Producto::class);
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(Usuario::class);
    }
}
