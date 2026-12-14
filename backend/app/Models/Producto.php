<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Producto del catálogo. El stock solo cambia al aprobar un ajuste o un reporte (RN-41, RN-63). */
class Producto extends Model
{
    protected $table = 'productos';

    public $timestamps = false;

    protected $fillable = ['codigo', 'sku', 'barras', 'nombre', 'categoria', 'bodega_id', 'ubicacion', 'stock', 'minimo', 'activo'];

    protected function casts(): array
    {
        return ['activo' => 'boolean', 'stock' => 'integer', 'minimo' => 'integer'];
    }

    public function bodega(): BelongsTo
    {
        return $this->belongsTo(Bodega::class);
    }

    public function asignaciones(): HasMany
    {
        return $this->hasMany(Asignacion::class);
    }

    public function reportes(): HasMany
    {
        return $this->hasMany(Reporte::class);
    }
}
