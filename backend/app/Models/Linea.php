<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Lo contado de un producto dentro de un conteo. */
class Linea extends Model
{
    protected $table = 'lineas';

    public $timestamps = false;

    protected $fillable = ['conteo_id', 'producto_id', 'sistema', 'contado', 'previo', 'observacion', 'automatico', 'marcado'];

    protected function casts(): array
    {
        return ['automatico' => 'boolean', 'marcado' => 'boolean'];
    }

    public function conteo(): BelongsTo
    {
        return $this->belongsTo(Conteo::class);
    }

    public function producto(): BelongsTo
    {
        return $this->belongsTo(Producto::class);
    }
}
