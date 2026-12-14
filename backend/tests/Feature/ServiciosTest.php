<?php

namespace Tests\Feature;

use App\Logica\Inventario as L;
use App\Servicios\Bd;
use App\Servicios\Bodegas;
use App\Servicios\Conteos;
use App\Servicios\Productos;
use App\Servicios\Reportes;
use App\Servicios\Tablero;
use App\Servicios\Usuarios;
use Illuminate\Support\Facades\Schema;
use Tests\ConBase;

/**
 * Las mismas pruebas de `frontend/src/data/repo.test.js`, contra PostgreSQL real.
 * Cada prueba recibe una base recién sembrada y le pasa la hora a mano.
 */
class ServiciosTest extends ConBase
{
    public function test_datos_de_ejemplo_sesion_y_panel(): void
    {
        $this->assertTrue(Schema::hasTable('personal_access_tokens'));
        $this->assertSame(6, Bd::escalar('SELECT COUNT(*) FROM conteos'));

        $op = $this->bien(Usuarios::iniciarSesion('estudiante@uleam.edu.ec', '123456'));
        $this->assertSame(['Operador', 'Bodega A'], [$op['usuario']['rol'], $op['usuario']['bodega']]);
        $this->assertArrayNotHasKey('clave', $op['usuario']); // la contraseña nunca sale en la respuesta

        // el correo no distingue mayúsculas
        $admin = $this->bien(Usuarios::iniciarSesion('ADMIN@uleam.edu.ec', 'admin123'));
        $this->assertSame('Administrador', $admin['usuario']['rol']);
        $this->mal(Usuarios::iniciarSesion('', ''), 'Datos incompletos');
        $this->mal(Usuarios::iniciarSesion('estudiante@uleam.edu.ec', 'otra'), 'Credenciales incorrectas');
        $this->mal(Usuarios::iniciarSesion('amartinez@uleam.edu.ec', '123456'), 'Usuario inactivo', 'Comunícate con el administrador.');

        $p = Tablero::panel();
        $this->assertSame([1, 1, 1], [$p['enCurso'], $p['porRevisar'], $p['reportesPorAprobar']]);
        $this->assertSame('12,5', L::formatoPct($p['promedio']));
        $this->assertSame(['Almacén C', 'Bodega A'], array_column($p['atencion'], 'nombre'));
        $this->assertCount(4, $p['actividad']);

        $t = Tablero::totalesAdmin();
        $this->assertSame([54, 4, 96 + 72 + 120 + 24, 6, 1], [$t['productos'], $t['bodegas'], $t['ubicaciones'], $t['usuarios'], $t['inactivos']]);
        $this->assertSame(4, $t['bajoMinimo']); // Audífonos, Caja de cereal, Manzanas, Pollo

        $inicio = Tablero::inicio();
        // en curso + por revisar, programados, revisados
        $this->assertSame([2, 1, 3], [$inicio['seguidos'], $inicio['normales'], $inicio['concretados']]);
        $this->assertSame('continuar', L::botonConteo($inicio['conteos'], self::JOSE, $this->ahora)['tipo']);
    }

    public function test_conteo_en_curso_lineas_observacion_obligatoria_y_cierre(): void
    {
        $datos = Conteos::obtener(self::EN_CURSO);
        $this->assertCount(5, $datos['lineas']);
        $fin = $datos['conteo']['fin'];
        $ahora = $this->ahora;
        $linea = fn (int $producto, $contado, ?string $observacion = null) => [
            'conteoId' => self::EN_CURSO, 'productoId' => $producto, 'contado' => $contado, 'observacion' => $observacion,
        ];

        $this->mal(Conteos::guardarLinea($linea(self::AUDIFONOS, 12), self::JOSE, $ahora),
            'Falta la observación', 'Explica la diferencia: la discrepancia supera el 20 %.');
        $this->mal(Conteos::guardarLinea($linea(self::AUDIFONOS, -1, 'x'), self::JOSE, $ahora), 'Campos incompletos.');
        $this->mal(Conteos::guardarLinea($linea(self::CEREAL, 5, 'x'), self::JOSE, $ahora),
            'Producto fuera del conteo', 'Este producto no está incluido en el conteo de hoy.');
        // solo el responsable (RN-51)
        $this->mal(Conteos::guardarLinea($linea(self::AUDIFONOS, 20), self::CARLOS, $ahora), 'Acción no permitida');
        // ya venció
        $this->mal(Conteos::guardarLinea($linea(self::AUDIFONOS, 20), self::JOSE, $fin), 'Acción no permitida');

        $this->bien(Conteos::guardarLinea($linea(self::AUDIFONOS, 12, 'Se dañaron en la bodega.'), self::JOSE, $ahora));
        // corregir un conteo: 5 % y sin nota
        $this->bien(Conteos::guardarLinea($linea(self::AUDIFONOS, 19), self::JOSE, $ahora));
        $this->assertNull(Bd::escalar('SELECT observacion FROM lineas WHERE conteo_id = :c AND producto_id = :p',
            ['c' => self::EN_CURSO, 'p' => self::AUDIFONOS]));

        $this->mal(Conteos::finalizar(self::EN_CURSO, self::CARLOS, $ahora), 'Acción no permitida');
        $this->bien(Conteos::finalizar(self::EN_CURSO, self::JOSE, $ahora));
        $c = Conteos::obtener(self::EN_CURSO)['conteo'];
        $this->assertSame(['Por revisar', 'operador', $ahora], [$c['estado'], $c['cierre'], $c['finalizadoEn']]);
        $this->mal(Conteos::finalizar(self::EN_CURSO, self::JOSE, $ahora), 'Acción no permitida');
    }

    public function test_se_agota_el_tiempo_y_no_se_aprueba_un_conteo_vacio(): void
    {
        $this->assertSame(0, Conteos::sincronizar($this->ahora + self::MIN));
        $fin = Conteos::obtener(self::EN_CURSO)['conteo']['fin'];
        $this->assertSame(1, Conteos::sincronizar($fin + self::MIN));

        $r = Conteos::obtener(self::EN_CURSO);
        $this->assertSame(['Por revisar', 'tiempo', $fin], [$r['conteo']['estado'], $r['conteo']['cierre'], $r['conteo']['finalizadoEn']]);
        $audifonos = collect($r['lineas'])->firstWhere('productoId', self::AUDIFONOS);
        $this->assertSame([0, 1], [$audifonos['contado'], $audifonos['automatico']]);

        // RN-54: el conteo de A de la semana pasada ya está revisado; el siguiente de A sin empezar se cierra en 0
        $this->bien(Conteos::programar([
            'bodegaId' => self::A, 'responsableId' => self::JOSE, 'inicio' => self::en(0, 13), 'fin' => self::en(0, 14),
            'alcance' => 'seleccion', 'seleccion' => [self::MONITOR], 'ciego' => false,
        ], $this->ahora + self::MIN));
        $this->assertSame(1, Conteos::sincronizar(self::en(0, 15)));

        $vacio = collect(Conteos::listar())->firstWhere('inicio', self::en(0, 13));
        $this->assertSame('Por revisar', $vacio['estado']);
        $this->mal(Conteos::aprobarAjuste($vacio['id'], self::ADMIN, self::en(0, 15)),
            'Hay un conteo anterior sin revisar', 'Revisa primero el conteo de Bodega A del Dic 10.');
        $this->bien(Conteos::aprobarAjuste(self::EN_CURSO, self::ADMIN, self::en(0, 15))); // el anterior sí
        $this->mal(Conteos::aprobarAjuste($vacio['id'], self::ADMIN, self::en(0, 15)),
            'Conteo sin productos contados', 'Nadie contó ningún producto. Solicita un reconteo.');
        // Audífonos se contó en 0 por tiempo y, aun así, ese ajuste ya cambió el stock: es lo que dice la regla
        $this->assertSame(0, Productos::obtener(self::AUDIFONOS)['stock']);
    }

    public function test_aprobar_ajuste_y_pedir_reconteo(): void
    {
        $ahora = $this->ahora;
        $this->mal(Conteos::aprobarAjuste(6, self::ADMIN, $ahora), 'Acción no permitida'); // ya revisado
        $this->mal(Conteos::pedirReconteo(self::TEXTIL, [], 'x', $ahora), 'Selecciona al menos un producto');
        $this->mal(Conteos::pedirReconteo(self::TEXTIL, [self::CHOMPA], '  ', $ahora), 'Falta el motivo');

        $this->bien(Conteos::pedirReconteo(self::TEXTIL, [self::CHOMPA], 'Verificar la devolución', $ahora));
        $r = Conteos::obtener(self::TEXTIL);
        $this->assertSame(['En curso', $ahora, $ahora + 6 * 60 * self::MIN],
            [$r['conteo']['estado'], $r['conteo']['reabiertoDesde'], $r['conteo']['reabiertoHasta']]);
        $chompa = collect($r['lineas'])->firstWhere('productoId', self::CHOMPA);
        $this->assertSame([null, 35, 1], [$chompa['contado'], $chompa['previo'], $chompa['marcado']]);

        $lista = collect(Conteos::listar())->firstWhere('id', self::TEXTIL);
        $this->assertSame(['hechos' => 0, 'total' => 1], $lista['avance']);
        // no está marcado
        $this->mal(Conteos::guardarLinea(['conteoId' => self::TEXTIL, 'productoId' => self::CAMISETA, 'contado' => 70], self::MARIA, $ahora),
            'Producto fuera del conteo');
        $this->mal(Conteos::programar([
            'bodegaId' => self::B, 'responsableId' => self::MARIA, 'inicio' => self::en(0, 11), 'fin' => self::en(0, 12), 'alcance' => 'toda',
        ], $ahora), 'Bodega ocupada');

        // si no recuenta y se acaba el tiempo, vuelve su valor anterior, no 0
        // (también se cierra el conteo en curso de A)
        $this->assertSame(2, Conteos::sincronizar($ahora + 7 * 60 * self::MIN));
        $r = Conteos::obtener(self::TEXTIL);
        $igual = collect($r['lineas'])->firstWhere('productoId', self::CHOMPA);
        $this->assertSame(['Por revisar', 35, 0, 0, null],
            [$r['conteo']['estado'], $igual['contado'], $igual['automatico'], $igual['marcado'], $igual['previo']]);

        // segundo intento: ahora sí recuenta
        $luego = $ahora + 8 * 60 * self::MIN;
        $this->bien(Conteos::pedirReconteo(self::TEXTIL, [self::CHOMPA], 'Otra vez', $luego));
        $this->bien(Conteos::guardarLinea(
            ['conteoId' => self::TEXTIL, 'productoId' => self::CHOMPA, 'contado' => 33, 'observacion' => 'Se devolvieron 2.'],
            self::MARIA, $luego,
        ));
        $this->bien(Conteos::finalizar(self::TEXTIL, self::MARIA, $luego));
        $this->bien(Conteos::aprobarAjuste(self::TEXTIL, self::ADMIN, $ahora + 9 * 60 * self::MIN));

        $stocks = array_map(fn ($p) => [$p['nombre'], $p['stock']], Productos::listar('', self::B));
        sort($stocks);
        $this->assertSame([
            ['Camiseta algodón', 72], ['Chompa polar', 33], ['Medias (paquete x3)', 30], ['Pantalón jean', 45],
        ], $stocks);
        $c = Bd::una('SELECT estado, aprobado_por AS "aprobadoPor" FROM conteos WHERE id = :id', ['id' => self::TEXTIL]);
        $this->assertSame(['Revisado', self::ADMIN], [$c['estado'], $c['aprobadoPor']]);
    }

    public function test_programar_editar_cancelar_e_iniciar_un_conteo(): void
    {
        $ahora = $this->ahora;
        $base = [
            'bodegaId' => self::C, 'responsableId' => self::JUAN, 'inicio' => self::en(0, 9), 'fin' => self::en(0, 15),
            'alcance' => 'toda', 'ciego' => true,
        ];
        $this->mal(Conteos::programar(['responsableId' => null] + $base, $ahora), 'Campos incompletos');
        $this->mal(Conteos::programar(['inicio' => self::en(-1, 9), 'fin' => self::en(-1, 15)] + $base, $ahora), 'Fecha no válida');
        $this->mal(Conteos::programar(['fin' => self::en(0, 18)] + $base, $ahora), 'Horario no válido');
        $this->mal(Conteos::programar(['inicio' => self::en(0, 7), 'fin' => self::en(0, 9, 30)] + $base, $ahora),
            'Horario no válido', 'La hora de fin ya pasó. Elige una hora posterior a la actual.');
        $this->mal(Conteos::programar(['alcance' => 'seleccion', 'seleccion' => []] + $base, $ahora), 'Sin productos');
        // Jose es de la bodega A
        $this->mal(Conteos::programar(['responsableId' => self::JOSE, 'inicio' => self::en(0, 13)] + $base, $ahora), 'Responsable no válido');
        // choca con el conteo de A de la próxima semana
        $this->mal(Conteos::programar([
            'bodegaId' => self::A, 'responsableId' => self::CARLOS, 'inicio' => self::en(7, 10), 'fin' => self::en(7, 12), 'alcance' => 'toda',
        ], $ahora), 'Bodega ocupada');

        $this->assertSame(['productos' => 6, 'estantes' => 6], Conteos::contarAlcance($base));
        $hecho = $this->bien(Conteos::programar($base, $ahora));
        $this->assertSame(6, $hecho['productos']);
        $nuevo = collect(Conteos::listar())->firstWhere('id', $hecho['id']);
        $this->assertSame(['Programado', 6, 0], [$nuevo['estado'], $nuevo['resumen']['total'], $nuevo['resumen']['contados']]);

        // RN-48: se puede editar mientras no empiece (aquí, solo una categoría) y se reconstruyen las líneas
        $this->bien(Conteos::programar(['alcance' => 'categoria', 'categoria' => 'Alimentos'] + $base, $ahora, $hecho['id']));
        $this->assertSame(6, Bd::escalar('SELECT COUNT(*) FROM lineas WHERE conteo_id = :id', ['id' => $hecho['id']]));

        // RN-47: al empezar se toma el stock de ese momento, se quitan los inactivos y se suman los nuevos
        Productos::cambiarActivo(14, false); // Carne de res
        $this->bien(Productos::guardar([
            'nombre' => 'Leche', 'barras' => '7861234599990', 'categoria' => 'Alimentos', 'bodegaId' => self::C, 'minimo' => 5, 'stock' => 7,
        ], self::ADMIN, $ahora));

        $this->mal(Conteos::iniciar($hecho['id'], self::JOSE, $ahora), 'Acción no permitida');
        $this->mal(Conteos::iniciar($hecho['id'], self::JUAN, self::en(0, 8)), 'Aún no empieza', 'El conteo empieza a las 9:00 AM.');
        // ya llegó su hora
        $this->mal(Conteos::cancelar($hecho['id'], self::en(0, 9, 1)), 'Acción no permitida');
        $this->bien(Conteos::iniciar($hecho['id'], self::JUAN, $ahora));

        $r = Conteos::obtener($hecho['id']);
        $this->assertSame('En curso', $r['conteo']['estado']);
        $this->assertCount(6, $r['lineas']); // 6 − Carne de res + Leche
        $this->assertTrue(collect($r['lineas'])->contains(fn ($l) => $l['nombre'] === 'Leche' && $l['sistema'] === 7));
        $this->assertFalse(collect($r['lineas'])->contains('productoId', 14));
        $this->mal(Productos::cambiarActivo(self::CEREAL, false), 'No se puede desactivar', 'El producto está en un conteo en curso.');

        // conteo ciego: el mapa no muestra lo contado hasta que cierre (RN-52)
        // (sin nota aunque la diferencia sea del 92 %)
        $this->bien(Conteos::guardarLinea(['conteoId' => $hecho['id'], 'productoId' => self::CEREAL, 'contado' => 1], self::JUAN, $ahora));
        $visto = fn (bool $oculto) => collect(Tablero::mapa(self::C, $oculto)['productos'])->firstWhere('id', self::CEREAL)['linea']['contado'];
        $this->assertSame(12, $visto(true)); // la línea del conteo anterior
        $this->assertSame(1, $visto(false));

        // otro conteo programado se puede cancelar antes de su hora
        $this->mal(Conteos::programar([
            'bodegaId' => self::D, 'responsableId' => self::ANA, 'inicio' => self::en(2, 9), 'fin' => self::en(2, 11), 'alcance' => 'toda',
        ], $ahora), 'Responsable no válido'); // Ana está inactiva

        $b = $this->bien(Conteos::programar([
            'bodegaId' => self::A, 'responsableId' => self::CARLOS, 'inicio' => self::en(3, 9), 'fin' => self::en(3, 11),
            'alcance' => 'categoria', 'categoria' => 'Electrónica',
        ], $ahora));
        $this->bien(Conteos::cancelar($b['id'], $ahora));
        $this->assertNull(Bd::una('SELECT id FROM conteos WHERE id = :id', ['id' => $b['id']]));
        $this->assertSame(0, Bd::escalar('SELECT COUNT(*) FROM lineas WHERE conteo_id = :id', ['id' => $b['id']]));
    }

    public function test_reportes_de_defecto_crear_aprobar_con_baja_y_rechazar(): void
    {
        $ahora = $this->ahora;
        $base = [
            'productoId' => self::BOLIGRAFOS, 'tipo' => 'Dañado', 'unidades' => 2, 'descripcion' => 'Cajas rotas',
            'foto' => '/fotos/evidencia.jpg', 'usuarioId' => self::JOSE,
        ];
        $this->mal(Reportes::crear(['descripcion' => ''] + $base, $ahora), 'Campos incompletos.');
        $this->mal(Reportes::crear(['foto' => null] + $base, $ahora), 'Falta la evidencia.');
        $this->mal(Reportes::crear(['unidades' => 0] + $base, $ahora), 'Unidades no válidas');
        $this->mal(Reportes::crear(['unidades' => 99] + $base, $ahora), 'Unidades de más');

        $nuevo = $this->bien(Reportes::crear(['latitud' => -0.95, 'longitud' => -80.7] + $base, $ahora));
        $this->assertSame('REP-003', $nuevo['codigo']);
        $propios = Reportes::listar(self::JOSE);
        $this->assertSame(['REP-003', 'REP-002', 'REP-001'], array_column($propios, 'codigo'));
        $this->assertSame(-0.95, $propios[0]['latitud']);

        $this->bien(Reportes::aprobar($nuevo['id'], self::ADMIN, $ahora));
        $this->assertSame(46, Productos::obtener(self::BOLIGRAFOS)['stock']);
        $this->mal(Reportes::aprobar($nuevo['id'], self::ADMIN, $ahora), 'Acción no permitida');

        // RN-56: el Monitor está en un conteo en curso
        $monitor = $this->bien(Reportes::crear(['productoId' => self::MONITOR, 'unidades' => 1] + $base, $ahora));
        $this->mal(Reportes::aprobar($monitor['id'], self::ADMIN, $ahora), 'Producto en conteo');
        $this->mal(Reportes::rechazar($monitor['id'], ' ', self::ADMIN, $ahora), 'Falta el motivo');
        $this->bien(Reportes::rechazar($monitor['id'], 'La foto no se ve.', self::ADMIN, $ahora));
        $this->assertSame('La foto no se ve.', Reportes::obtener($monitor['id'])['motivo']);

        // el reporte del cereal (REP-002) baja 3 unidades
        $this->bien(Reportes::aprobar(2, self::ADMIN, $ahora));
        $this->assertSame(9, Productos::obtener(self::CEREAL)['stock']);

        // reporte hecho desde un conteo ciego: sin tope al enviarlo, se valida al aprobar
        $ciego = $this->bien(Reportes::crear(['unidades' => 500, 'sinTope' => true] + $base, $ahora));
        $this->mal(Reportes::aprobar($ciego['id'], self::ADMIN, $ahora), 'Stock insuficiente');
        $this->bien(Reportes::rechazar($ciego['id'], 'Cantidad imposible.', self::ADMIN, $ahora));

        // sin stock no se reporta
        $todo = $this->bien(Reportes::crear(['unidades' => 46] + $base, $ahora));
        $this->bien(Reportes::aprobar($todo['id'], self::ADMIN, $ahora));
        $this->mal(Reportes::crear($base, $ahora), 'Sin stock');
    }

    public function test_catalogo_productos_escaner_y_ubicaciones(): void
    {
        $ahora = $this->ahora;
        $base = ['nombre' => 'Lápiz', 'barras' => '7861234500064', 'categoria' => 'Suministros', 'bodegaId' => self::D, 'minimo' => 3];
        $this->mal(Productos::guardar(['nombre' => ''] + $base, self::ADMIN, $ahora), 'Campos incompletos');
        $this->mal(Productos::guardar(['barras' => '123'] + $base, self::ADMIN, $ahora), 'Código no válido', 'El código de barras debe tener 13 dígitos.');
        // el 7861234500064 es el del Mouse
        $this->mal(Productos::guardar($base, self::ADMIN, $ahora), 'Código duplicado', 'Ya existe un producto con ese código de barras.');
        $this->mal(Productos::guardar(['barras' => '7861234500071', 'ubicacion' => 'P9-E01-N1'] + $base, self::ADMIN, $ahora), 'Ubicación no válida');

        $nuevo = $this->bien(Productos::guardar(['barras' => '7861234500071', 'ubicacion' => 'P1-E03-N2'] + $base, self::ADMIN, $ahora));
        $this->assertSame('PRD-055', Productos::obtener($nuevo['id'])['codigo']);

        // editar: el stock no se toca; cambiar de ubicación deja historial
        $this->bien(Productos::guardar(
            ['id' => $nuevo['id'], 'barras' => '7861234500071', 'ubicacion' => 'P2-E01-N1', 'stock' => 999] + $base, self::ADMIN, $ahora,
        ));
        $e = Productos::obtener($nuevo['id']);
        $this->assertSame([0, 'P2-E01-N1'], [$e['stock'], $e['ubicacion']]);
        $this->assertSame(2, Bd::escalar('SELECT COUNT(*) FROM asignaciones WHERE producto_id = :id', ['id' => $nuevo['id']]));

        // escáner del operador de la bodega A
        $jose = Usuarios::iniciarSesion('estudiante@uleam.edu.ec', '123456')['usuario'];
        $this->mal(Productos::validarEscaneo('0000000000000', $jose),
            'Código no registrado', 'Pide al administrador que registre el producto en el catálogo.');
        $this->mal(Productos::validarEscaneo('7861234500071', $jose), 'Producto de otra bodega', 'Este producto pertenece a Oficina D.');

        // el Mouse está en el conteo en curso
        $this->mal(Productos::cambiarActivo(self::MOUSE, false), 'No se puede desactivar');
        $this->bien(Productos::cambiarActivo(12, false)); // Mouse pad
        $mousePad = Productos::obtener(12);
        $this->mal(Productos::validarEscaneo($mousePad['barras'], $jose), 'Producto inactivo', 'Este producto fue desactivado por el administrador.');

        $escaneo = $this->bien(Productos::validarEscaneo('7861234500064', $jose));
        $this->assertSame(self::MOUSE, $escaneo['producto']['id']);

        $this->mal(Productos::asignarUbicacion(['productoId' => self::MOUSE, 'ubicacion' => 'P2-E03-N1', 'usuarioId' => self::JOSE], $ahora),
            'Sin cambios', 'El producto ya está en esa ubicación.');
        $this->mal(Productos::asignarUbicacion(['productoId' => self::MOUSE, 'ubicacion' => 'P5-E01-N1', 'usuarioId' => self::JOSE], $ahora),
            'Ubicación no válida');
        $this->bien(Productos::asignarUbicacion(['productoId' => self::MOUSE, 'ubicacion' => 'P3-E02-N1', 'usuarioId' => self::JOSE], $ahora));
        $this->assertSame('P3-E02-N1', Productos::obtener(self::MOUSE)['ubicacion']);
        $this->assertSame('Jose David Pacheco asignó P3-E02-N1 a Mouse inalámbrico', Tablero::panel()['actividad'][0]['texto']);

        // buscador: sin acentos ni mayúsculas
        $this->assertSame(['Lápiz'], array_column(Productos::listar('LAPIZ'), 'nombre'));
    }

    public function test_usuarios_y_bodegas(): void
    {
        $base = ['nombre' => 'Pedro Gil', 'correo' => 'pgil@uleam.edu.ec', 'clave' => 'abc123', 'rol' => 'Operador', 'bodegaId' => self::B];
        $this->mal(Usuarios::guardar(['nombre' => ''] + $base), 'Campos incompletos');
        $this->mal(Usuarios::guardar(['correo' => 'pgil@gmail.com'] + $base), 'Correo no válido');
        $this->mal(Usuarios::guardar(['correo' => 'MGARCIA@uleam.edu.ec'] + $base), 'Correo duplicado');
        $this->mal(Usuarios::guardar(['clave' => '123'] + $base), 'Contraseña corta');

        $nuevo = $this->bien(Usuarios::guardar($base));
        // editar sin tocar la clave
        $this->bien(Usuarios::guardar(['id' => $nuevo['id'], 'clave' => ''] + $base));
        $this->bien(Usuarios::iniciarSesion('pgil@uleam.edu.ec', 'abc123'));

        // RN-50 y administrador único
        $this->mal(Usuarios::cambiarActivo(self::JOSE, false, self::ADMIN), 'Conteo asignado', 'Reasigna su conteo antes de desactivarlo.');
        $this->mal(Usuarios::guardar(['id' => self::JOSE, 'nombre' => 'Jose', 'correo' => 'estudiante@uleam.edu.ec', 'bodegaId' => self::B] + $base),
            'Conteo asignado', 'Reasigna sus conteos antes de cambiar su rol o su bodega.');
        $this->mal(Usuarios::cambiarActivo(self::ADMIN, false, self::ADMIN), 'Acción no permitida',
            'No puedes desactivarte a ti mismo. Siempre debe quedar un administrador activo.');

        $this->bien(Usuarios::cambiarActivo($nuevo['id'], false, self::ADMIN));
        $this->assertSame('Usuario inactivo', Usuarios::iniciarSesion('pgil@uleam.edu.ec', 'abc123')['titulo']);
        $this->bien(Usuarios::cambiarActivo(self::ANA, true, self::ADMIN)); // reactivar a Ana

        // bodegas: no se quitan ubicaciones con productos (RN-45)
        $a = Bodegas::obtener(self::A);
        $datos = ['id' => self::A, 'nombre' => $a['nombre'], 'categoria' => $a['categoria'], 'jefeId' => $a['jefeId'],
            'pasillos' => 3, 'estantes' => $a['estantes'], 'niveles' => $a['niveles']];
        $r = Bodegas::guardar($datos);
        $this->assertSame('Ubicaciones en uso', $r['titulo']);
        $this->assertStringStartsWith('Hay ', $r['mensaje']);
        $this->assertStringEndsWith(' productos en ubicaciones que se eliminarían. Reubícalos primero con el Escáner.', $r['mensaje']);
        $this->bien(Bodegas::guardar(['pasillos' => 5] + $datos));
        $this->mal(Bodegas::guardar(['nombre' => 'almacén c'] + $datos), 'Nombre duplicado');
        $this->mal(Bodegas::guardar(['niveles' => 9] + $datos), 'Distribución no válida');
        $this->bien(Bodegas::guardar(['nombre' => 'Bodega E', 'categoria' => 'Herramientas', 'pasillos' => 2, 'estantes' => 3, 'niveles' => 2]));
        $this->assertSame(5, Tablero::totalesAdmin()['bodegas']);
    }

    public function test_mapa_de_la_bodega_a_segun_la_guia(): void
    {
        $mapa = Tablero::mapa(self::A, false)['mapa'];
        $this->assertSame(24, $mapa['resumen']['total']);
        $e = $mapa['estantes'];
        $this->assertSame('Vacio', $e['P4-E06']['estado']);
        $this->assertSame('Critica', $e['P2-E03']['estado']);    // Mouse (24 %) y Mouse pad
        $this->assertSame('Media', $e['P1-E01']['estado']);      // Monitor 15 %
        $this->assertSame('SinContar', $e['P3-E01']['estado']);  // Audífonos sin contar
        $this->assertSame('SinNovedad', $e['P1-E02']['estado']);
    }
}
