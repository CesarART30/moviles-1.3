<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Conteo de inventario. Estados: Programado → En curso → Por revisar → Revisado
 * (un reconteo lo devuelve de Por revisar a En curso). Las fechas son milisegundos.
 */
class Conteo extends Model
{
    public const PROGRAMADO = 'Programado';

    public const EN_CURSO = 'En curso';

    public const POR_REVISAR = 'Por revisar';

    public const REVISADO = 'Revisado';

    protected $table = 'conteos';

    public $timestamps = false;

    protected $fillable = [
        'bodega_id', 'responsable_id', 'inicio', 'fin', 'alcance', 'categoria', 'ciego', 'estado',
        'iniciado_en', 'finalizado_en', 'cierre', 'motivo_reconteo', 'reabierto_desde', 'reabierto_hasta',
        'aprobado_por', 'aprobado_en',
    ];

    protected function casts(): array
    {
        return ['ciego' => 'boolean'];
    }

    public function bodega(): BelongsTo
    {
        return $this->belongsTo(Bodega::class);
    }

    public function responsable(): BelongsTo
    {
        return $this->belongsTo(Usuario::class, 'responsable_id');
    }

    public function lineas(): HasMany
    {
        return $this->hasMany(Linea::class);
    }
}
