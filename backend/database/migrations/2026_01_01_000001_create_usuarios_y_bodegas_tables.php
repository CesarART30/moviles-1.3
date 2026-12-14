<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Usuarios y bodegas van juntos porque se apuntan entre sí: el jefe de una bodega es un
 * usuario y cada operador pertenece a una bodega. Las dos llaves son diferidas, así el
 * orden en que se insertan da igual dentro de una transacción.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('usuarios', function (Blueprint $t) {
            $t->id();
            $t->text('nombre');
            $t->text('correo');
            $t->text('clave'); // hash de bcrypt, nunca la contraseña
            $t->text('rol');
            $t->unsignedBigInteger('bodega_id')->nullable();
            $t->boolean('activo')->default(true);
        });
        DB::statement("ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check CHECK (rol IN ('Operador', 'Administrador'))");
        // El correo es único sin distinguir mayúsculas
        DB::statement('CREATE UNIQUE INDEX usuarios_correo_uq ON usuarios (lower(correo))');

        Schema::create('bodegas', function (Blueprint $t) {
            $t->id();
            $t->text('nombre');
            $t->text('categoria');
            $t->foreignId('jefe_id')->nullable()->constrained('usuarios')->deferrable()->initiallyImmediate(false);
            $t->integer('pasillos');
            $t->integer('estantes');
            $t->integer('niveles');
        });
        DB::statement('ALTER TABLE bodegas ADD CONSTRAINT bodegas_distribucion_check CHECK (pasillos BETWEEN 1 AND 8 AND estantes BETWEEN 1 AND 10 AND niveles BETWEEN 1 AND 5)');
        DB::statement('CREATE UNIQUE INDEX bodegas_nombre_uq ON bodegas (lower(nombre))');

        // La otra mitad del par, cuando las dos tablas ya existen
        Schema::table('usuarios', function (Blueprint $t) {
            $t->foreign('bodega_id')->references('id')->on('bodegas')->deferrable()->initiallyImmediate(false);
        });
    }

    public function down(): void
    {
        Schema::table('usuarios', fn (Blueprint $t) => $t->dropForeign(['bodega_id']));
        Schema::dropIfExists('bodegas');
        Schema::dropIfExists('usuarios');
    }
};
