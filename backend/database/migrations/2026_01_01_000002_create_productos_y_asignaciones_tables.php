<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** El catálogo y el historial de ubicaciones que deja el Escáner. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('productos', function (Blueprint $t) {
            $t->id();
            $t->text('codigo')->unique();           // PRD-001, correlativo (RN-13)
            $t->text('sku')->nullable();            // del proveedor (consulta de stock en DummyJSON)
            $t->text('barras')->unique();           // EAN-13
            $t->text('nombre');
            $t->text('categoria');
            $t->foreignId('bodega_id')->constrained('bodegas');
            $t->text('ubicacion')->nullable();      // P1-E02-N3
            $t->integer('stock')->default(0);
            $t->integer('minimo')->default(0);
            $t->boolean('activo')->default(true);
            $t->index('bodega_id');
        });
        DB::statement('ALTER TABLE productos ADD CONSTRAINT productos_stock_check CHECK (stock >= 0)');

        Schema::create('asignaciones', function (Blueprint $t) {
            $t->id();
            $t->foreignId('producto_id')->constrained('productos');
            $t->text('desde')->nullable();
            $t->text('hasta');
            $t->foreignId('usuario_id')->constrained('usuarios');
            $t->bigInteger('creado_en'); // milisegundos, igual que en la app
        });
        DB::statement('CREATE INDEX asignaciones_usuario_ix ON asignaciones (usuario_id, creado_en DESC)');
    }

    public function down(): void
    {
        Schema::dropIfExists('asignaciones');
        Schema::dropIfExists('productos');
    }
};
