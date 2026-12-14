<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Conteos de inventario y lo contado de cada producto (líneas). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conteos', function (Blueprint $t) {
            $t->id();
            $t->foreignId('bodega_id')->constrained('bodegas');
            $t->foreignId('responsable_id')->constrained('usuarios');
            $t->bigInteger('inicio');
            $t->bigInteger('fin');
            $t->text('alcance');
            $t->text('categoria')->nullable();
            $t->boolean('ciego')->default(false);
            $t->text('estado');
            $t->bigInteger('iniciado_en')->nullable();
            $t->bigInteger('finalizado_en')->nullable();
            $t->text('cierre')->nullable();           // "operador" o "tiempo"
            $t->text('motivo_reconteo')->nullable();
            $t->bigInteger('reabierto_desde')->nullable();
            $t->bigInteger('reabierto_hasta')->nullable();
            $t->foreignId('aprobado_por')->nullable()->constrained('usuarios');
            $t->bigInteger('aprobado_en')->nullable();
            $t->index('estado');
        });
        DB::statement("ALTER TABLE conteos ADD CONSTRAINT conteos_alcance_check CHECK (alcance IN ('toda', 'categoria', 'seleccion'))");
        DB::statement("ALTER TABLE conteos ADD CONSTRAINT conteos_estado_check CHECK (estado IN ('Programado', 'En curso', 'Por revisar', 'Revisado'))");
        DB::statement('ALTER TABLE conteos ADD CONSTRAINT conteos_ventana_check CHECK (fin > inicio)');

        Schema::create('lineas', function (Blueprint $t) {
            $t->id();
            $t->foreignId('conteo_id')->constrained('conteos')->cascadeOnDelete();
            $t->foreignId('producto_id')->constrained('productos');
            $t->integer('sistema');                    // stock al empezar
            $t->integer('contado')->nullable();        // null = sin contar
            $t->integer('previo')->nullable();         // lo contado antes de un reconteo
            $t->text('observacion')->nullable();
            $t->boolean('automatico')->default(false); // lo puso el cierre, no el operador
            $t->boolean('marcado')->default(false);    // pedido para reconteo
            $t->unique(['conteo_id', 'producto_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lineas');
        Schema::dropIfExists('conteos');
    }
};
