<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Reportes de producto defectuoso (con foto y GPS) y la actividad reciente del Panel. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reportes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('producto_id')->constrained('productos');
            $t->text('tipo');
            $t->integer('unidades');
            $t->text('descripcion');
            // conteo desde el que se reportó; si el conteo se cancela queda en null
            $t->foreignId('conteo_id')->nullable()->constrained('conteos')->nullOnDelete();
            $t->text('foto')->nullable();              // "/fotos/abc.jpg"
            $t->double('latitud')->nullable();
            $t->double('longitud')->nullable();
            $t->foreignId('usuario_id')->constrained('usuarios');
            $t->bigInteger('creado_en');
            $t->text('estado')->default('En revisión');
            $t->text('motivo')->nullable();
            $t->foreignId('decidido_por')->nullable()->constrained('usuarios');
            $t->bigInteger('decidido_en')->nullable();
            $t->index('estado');
        });
        DB::statement('ALTER TABLE reportes ADD CONSTRAINT reportes_unidades_check CHECK (unidades >= 1)');
        DB::statement("ALTER TABLE reportes ADD CONSTRAINT reportes_estado_check CHECK (estado IN ('En revisión', 'Aprobado', 'Rechazado'))");

        Schema::create('actividad', function (Blueprint $t) {
            $t->id();
            $t->text('texto');
            $t->bigInteger('creado_en');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('actividad');
        Schema::dropIfExists('reportes');
    }
};
