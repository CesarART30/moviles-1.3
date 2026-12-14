<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Bodega con su distribución física: pasillos × estantes × niveles (RN-29). */
class Bodega extends Model
{
    protected $table = 'bodegas';

    public $timestamps = false;

    protected $fillable = ['nombre', 'categoria', 'jefe_id', 'pasillos', 'estantes', 'niveles'];

    public function jefe(): BelongsTo
    {
        return $this->belongsTo(Usuario::class, 'jefe_id');
    }

    public function productos(): HasMany
    {
        return $this->hasMany(Producto::class);
    }

    public function operadores(): HasMany
    {
        return $this->hasMany(Usuario::class);
    }

    public function conteos(): HasMany
    {
        return $this->hasMany(Conteo::class);
    }
}
