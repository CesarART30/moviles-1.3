<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Reporte de producto defectuoso, con foto de evidencia y ubicación GPS. */
class Reporte extends Model
{
    protected $table = 'reportes';

    public $timestamps = false;

    protected $fillable = [
        'producto_id', 'tipo', 'unidades', 'descripcion', 'conteo_id', 'foto', 'latitud', 'longitud',
        'usuario_id', 'creado_en', 'estado', 'motivo', 'decidido_por', 'decidido_en',
    ];

    protected function casts(): array
    {
        return ['latitud' => 'float', 'longitud' => 'float'];
    }

    public function producto(): BelongsTo
    {
        return $this->belongsTo(Producto::class);
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(Usuario::class);
    }

    public function conteo(): BelongsTo
    {
        return $this->belongsTo(Conteo::class);
    }
}
