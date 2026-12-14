<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

/**
 * Cuenta de Operador o Administrador. Es el dueño de los tokens de Sanctum.
 * La columna `clave` guarda el hash de bcrypt y nunca sale en una respuesta.
 */
class Usuario extends Authenticatable
{
    use HasApiTokens;

    public const OPERADOR = 'Operador';

    public const ADMINISTRADOR = 'Administrador';

    protected $table = 'usuarios';

    public $timestamps = false;

    protected $fillable = ['nombre', 'correo', 'clave', 'rol', 'bodega_id', 'activo'];

    protected $hidden = ['clave'];

    protected function casts(): array
    {
        return ['activo' => 'boolean'];
    }

    public function getAuthPassword(): string
    {
        return $this->clave;
    }

    public function bodega(): BelongsTo
    {
        return $this->belongsTo(Bodega::class);
    }

    public function conteos(): HasMany
    {
        return $this->hasMany(Conteo::class, 'responsable_id');
    }

    public function reportes(): HasMany
    {
        return $this->hasMany(Reporte::class);
    }

    public function esAdministrador(): bool
    {
        return $this->rol === self::ADMINISTRADOR;
    }
}
