<?php

namespace Tests\Feature;

use App\Support\Reloj;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\ConBase;

/**
 * Pruebas de la capa HTTP: sesión, permisos por rol, contrato de errores y foto de evidencia.
 *
 * Las reglas de negocio ya están cubiertas en ServiciosTest; aquí se comprueba que la API
 * las expone bien y que nadie entra ni ve lo que no le toca.
 */
class ApiTest extends ConBase
{
    private const CUENTA_ADMIN = ['admin@uleam.edu.ec', 'admin123'];

    private const CUENTA_OPERADOR = ['estudiante@uleam.edu.ec', '123456'];

    /** PNG de 1×1. */
    private const PNG = '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082';

    /** Por HTTP el reloj lo pone el servidor: se siembra con la hora real. */
    protected function horaDeSiembra(): int
    {
        return Reloj::ahora();
    }

    /** Entra y devuelve ['usuario' => ..., 'token' => ..., 'cab' => cabeceras para las siguientes peticiones]. */
    private function sesion(string $correo, string $clave): array
    {
        $r = $this->postJson('/auth/login', ['correo' => $correo, 'clave' => $clave]);
        $r->assertOk();

        return ['usuario' => $r->json('usuario'), 'token' => $r->json('token'), 'cab' => ['Authorization' => 'Bearer '.$r->json('token')]];
    }

    private function admin(): array
    {
        return $this->sesion(...self::CUENTA_ADMIN);
    }

    private function operador(): array
    {
        return $this->sesion(...self::CUENTA_OPERADOR);
    }

    // ---------- Sesión ----------

    public function test_salud_responde_sin_token(): void
    {
        $this->getJson('/salud')->assertOk()->assertJson(['ok' => true, 'servicio' => 'inventrex']);
    }

    public function test_login_devuelve_token_y_usuario_sin_clave(): void
    {
        $r = $this->postJson('/auth/login', ['correo' => 'admin@uleam.edu.ec', 'clave' => 'admin123'])->assertOk();
        $this->assertTrue($r->json('ok'));
        $this->assertNotEmpty($r->json('token'));
        $this->assertSame('Administrador', $r->json('usuario.rol'));
        $this->assertArrayNotHasKey('clave', $r->json('usuario'));
    }

    public function test_login_malo_da_401_con_el_texto_de_la_alerta(): void
    {
        $this->postJson('/auth/login', ['correo' => 'admin@uleam.edu.ec', 'clave' => 'nope'])
            ->assertStatus(401)
            ->assertExactJson(['ok' => false, 'titulo' => 'Credenciales incorrectas', 'mensaje' => 'El correo o la contraseña son incorrectos.']);
    }

    public function test_sin_token_o_con_token_falso_no_se_entra(): void
    {
        $this->getJson('/conteos')->assertStatus(401)->assertJson(['ok' => false, 'mensaje' => 'Falta el token de la sesión.']);
        $this->getJson('/conteos', ['Authorization' => 'Bearer no-es-un-token'])->assertStatus(401);
    }

    public function test_yo_devuelve_el_usuario_del_token(): void
    {
        $op = $this->operador();
        $this->getJson('/auth/yo', $op['cab'])->assertOk()->assertJsonPath('usuario.correo', self::CUENTA_OPERADOR[0]);
    }

    public function test_un_usuario_desactivado_pierde_la_sesion(): void
    {
        // Carlos (id 3) no tiene conteos abiertos, así que se puede desactivar
        $carlos = $this->sesion('clopez@uleam.edu.ec', '123456');
        $this->patchJson('/usuarios/3/activo', ['activo' => false], $this->admin()['cab'])->assertOk();
        $this->getJson('/auth/yo', $carlos['cab'])->assertStatus(401)->assertJsonPath('mensaje', 'La cuenta ya no está activa.');
    }

    public function test_cerrar_sesion_invalida_el_token_en_el_servidor(): void
    {
        $op = $this->operador();
        $this->postJson('/auth/logout', [], $op['cab'])->assertOk()->assertJson(['ok' => true]);
        $this->getJson('/auth/yo', $op['cab'])->assertStatus(401);
    }

    public function test_un_token_vencido_ya_no_sirve(): void
    {
        $op = $this->operador();
        PersonalAccessToken::findToken($op['token'])->forceFill(['expires_at' => now()->subMinute()])->save();
        $this->getJson('/auth/yo', $op['cab'])->assertStatus(401)->assertJsonPath('mensaje', 'La sesión expiró. Vuelve a iniciar sesión.');
    }

    public function test_demasiados_intentos_de_login_se_frenan(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/auth/login', ['correo' => 'admin@uleam.edu.ec', 'clave' => 'mal'])->assertStatus(401);
        }
        $this->postJson('/auth/login', ['correo' => 'admin@uleam.edu.ec', 'clave' => 'admin123'])
            ->assertStatus(429)->assertJson(['ok' => false, 'titulo' => 'Demasiados intentos']);
    }

    // ---------- Permisos por rol ----------

    public function test_el_operador_no_entra_a_lo_del_administrador(): void
    {
        $cab = $this->operador()['cab'];
        $this->getJson('/usuarios', $cab)->assertStatus(403);
        $this->getJson('/tablero/panel', $cab)->assertStatus(403);
        $this->getJson('/tablero/totales', $cab)->assertStatus(403);
        $this->postJson('/restablecer', [], $cab)->assertStatus(403);
        $this->postJson('/conteos/1/aprobar', [], $cab)->assertStatus(403);
        $this->postJson('/reportes/1/aprobar', [], $cab)->assertStatus(403);
        $this->postJson('/bodegas', ['nombre' => 'X', 'categoria' => 'Y'], $cab)
            ->assertStatus(403)->assertJsonPath('mensaje', 'Esta acción es solo del administrador.');
    }

    public function test_el_operador_solo_ve_sus_propios_reportes(): void
    {
        // REP-001 y REP-002 son de Jose; María no debe verlos
        $maria = $this->sesion('mgarcia@uleam.edu.ec', '123456');
        $this->getJson('/reportes', $maria['cab'])->assertOk()->assertExactJson([]);

        $jose = $this->getJson('/reportes', $this->operador()['cab']);
        $this->assertSame(['REP-002', 'REP-001'], array_column($jose->json(), 'codigo'));

        // tampoco por id directo
        $this->getJson('/reportes/1', $maria['cab'])->assertStatus(403);
    }

    public function test_el_administrador_ve_todos_los_reportes_y_puede_filtrar(): void
    {
        $cab = $this->admin()['cab'];
        $this->assertSame(['REP-002', 'REP-001'], array_column($this->getJson('/reportes', $cab)->json(), 'codigo'));
        $pendientes = $this->getJson('/reportes?'.http_build_query(['estado' => 'En revisión']), $cab);
        $this->assertSame(['REP-002'], array_column($pendientes->json(), 'codigo'));
    }

    // ---------- Contrato de los errores de negocio ----------

    public function test_una_regla_de_negocio_sale_con_409_y_su_alerta(): void
    {
        // Guardar una línea con una diferencia del 40 % sin explicarla (RN-23)
        $cab = $this->operador()['cab'];
        $this->postJson('/conteos/2/lineas', ['productoId' => self::AUDIFONOS, 'contado' => 12], $cab)
            ->assertStatus(409)
            ->assertExactJson(['ok' => false, 'titulo' => 'Falta la observación', 'mensaje' => 'Explica la diferencia: la discrepancia supera el 20 %.']);

        $this->postJson('/conteos/2/lineas', ['productoId' => self::AUDIFONOS, 'contado' => 12, 'observacion' => 'Se dañaron en la bodega.'], $cab)
            ->assertOk()->assertJson(['ok' => true]);
    }

    public function test_un_cuerpo_con_el_tipo_equivocado_sale_con_422_y_alerta(): void
    {
        $this->postJson('/conteos/2/lineas', ['productoId' => 'no soy un número', 'contado' => 1], $this->operador()['cab'])
            ->assertStatus(422)
            ->assertJson(['ok' => false, 'titulo' => 'Datos no válidos'])
            ->assertJsonStructure(['mensaje', 'errores' => ['productoId']]);
    }

    public function test_lo_que_no_existe_sale_con_404(): void
    {
        $cab = $this->admin()['cab'];
        $this->getJson('/conteos/9999', $cab)->assertStatus(404)->assertJson(['ok' => false, 'mensaje' => 'El conteo no existe.']);
        $this->getJson('/productos/9999', $cab)->assertStatus(404);
        $this->getJson('/tablero/mapa/9999', $cab)->assertStatus(404);
        $this->getJson('/no-existe', $cab)->assertStatus(404)->assertJson(['ok' => false]);
    }

    public function test_un_codigo_de_barras_que_no_existe_devuelve_null(): void
    {
        $r = $this->getJson('/productos/barras/0000000000000', $this->operador()['cab'])->assertOk();
        $this->assertSame('null', $r->getContent());
    }

    // ---------- Lecturas que arman pantallas ----------

    public function test_las_pantallas_reciben_los_mismos_objetos_que_daba_sqlite(): void
    {
        $cab = $this->admin()['cab'];

        $inicio = $this->getJson('/tablero/inicio', $cab)->json();
        $this->assertSame([2, 1, 3], [$inicio['seguidos'], $inicio['normales'], $inicio['concretados']]);
        $primero = $inicio['conteos'][0];
        // camelCase y 0/1 igual que antes, para que las pantallas no cambien
        foreach (['bodegaId', 'responsableId', 'iniciadoEn', 'reabiertoHasta', 'resumen', 'avance'] as $clave) {
            $this->assertArrayHasKey($clave, $primero);
        }
        $this->assertContains($primero['ciego'], [0, 1]);

        $panel = $this->getJson('/tablero/panel', $cab)->json();
        $this->assertSame([1, 1, 1], [$panel['enCurso'], $panel['porRevisar'], $panel['reportesPorAprobar']]);
        $this->assertCount(4, $panel['actividad']);

        $mapa = $this->getJson('/tablero/mapa/'.self::A, $cab)->json();
        $this->assertSame(24, $mapa['mapa']['resumen']['total']);
        $this->assertSame('Vacio', $mapa['mapa']['estantes']['P4-E06']['estado']);

        $gestion = $this->getJson('/tablero/bodegas', $cab)->json();
        $this->assertSame(['Bodega A', 'Bodega B', 'Almacén C', 'Oficina D'], array_column(array_column($gestion, 'bodega'), 'nombre'));

        $totales = $this->getJson('/tablero/totales', $cab)->json();
        $this->assertSame(54, $totales['productos']);
    }

    public function test_el_buscador_de_productos_ignora_tildes_y_mayusculas(): void
    {
        $r = $this->getJson('/productos?texto=ALGODON', $this->operador()['cab']);
        $this->assertSame(['Camiseta algodón'], array_column($r->json(), 'nombre'));

        $activosDeB = $this->getJson('/productos?bodegaId=2&soloActivos=true', $this->operador()['cab'])->json();
        $this->assertCount(4, $activosDeB);
    }

    public function test_el_escaner_valida_contra_la_bodega_del_operador(): void
    {
        $cab = $this->operador()['cab'];
        $this->getJson('/productos/escaneo/7861234500064', $cab)->assertOk()->assertJsonPath('producto.id', self::MOUSE);

        // Camiseta algodón es de Bodega B
        $camiseta = $this->getJson('/productos/2', $cab)->json();
        $this->getJson("/productos/escaneo/{$camiseta['barras']}", $cab)
            ->assertStatus(409)->assertJsonPath('titulo', 'Producto de otra bodega');
    }

    public function test_asignar_ubicacion_y_ver_las_ultimas(): void
    {
        $cab = $this->operador()['cab'];
        $this->postJson('/productos/ubicacion', ['productoId' => self::MOUSE, 'ubicacion' => 'P3-E02-N1'], $cab)
            ->assertOk()->assertJsonPath('desde', 'P2-E03-N1');
        $ultimas = $this->getJson('/productos/ubicacion/ultimas', $cab)->json();
        $this->assertSame('P3-E02-N1', $ultimas[0]['hasta']);
        $this->assertCount(3, $ultimas);
    }

    public function test_sincronizar_devuelve_cuantos_conteos_cerro(): void
    {
        // con la base recién sembrada no hay nada vencido
        $this->postJson('/sincronizar', [], $this->operador()['cab'])->assertOk()->assertExactJson(['ok' => true, 'cerrados' => 0]);
    }

    // ---------- Foto de evidencia ----------

    public function test_subir_la_foto_y_usarla_en_un_reporte(): void
    {
        $cab = $this->operador()['cab'];
        $png = hex2bin(self::PNG);
        $subida = $this->post('/reportes/foto', ['archivo' => UploadedFile::fake()->createWithContent('evidencia.png', $png)], $cab)
            ->assertOk();
        $ruta = $subida->json('ruta');
        $this->assertStringStartsWith('/fotos/', $ruta);
        $this->assertStringEndsWith($ruta, $subida->json('url'));

        // el archivo queda servido
        $descarga = $this->get($ruta)->assertOk();
        $this->assertSame($png, file_get_contents($descarga->baseResponse->getFile()->getPathname()));

        $creado = $this->postJson('/reportes', [
            'productoId' => 18, 'tipo' => 'Dañado', 'unidades' => 2, 'descripcion' => 'Cajas rotas',
            'foto' => $ruta, 'latitud' => -0.95, 'longitud' => -80.7,
        ], $cab)->assertOk();
        $this->assertSame('REP-003', $creado->json('codigo'));

        // al leerlo, `foto` vuelve como URL absoluta: <Image source={{ uri }} /> la abre tal cual
        $leido = $this->getJson('/reportes/'.$creado->json('id'), $cab)->json();
        $this->assertSame($subida->json('url'), $leido['foto']);
        $this->assertSame('Jose David Pacheco', $leido['reportadoPor']);
        $this->assertSame(-0.95, $leido['latitud']);
    }

    public function test_un_archivo_que_no_es_imagen_se_rechaza(): void
    {
        $this->post('/reportes/foto', ['archivo' => UploadedFile::fake()->createWithContent('virus.exe', 'MZ')], $this->operador()['cab'])
            ->assertStatus(415);
    }

    public function test_una_foto_de_mas_de_8_mb_se_rechaza(): void
    {
        $this->post('/reportes/foto', ['archivo' => UploadedFile::fake()->create('enorme.jpg', 9 * 1024, 'image/jpeg')], $this->operador()['cab'])
            ->assertStatus(413);
    }

    public function test_un_reporte_sin_foto_se_rechaza_con_su_alerta(): void
    {
        $this->postJson('/reportes', ['productoId' => 18, 'tipo' => 'Dañado', 'unidades' => 2, 'descripcion' => 'Cajas rotas'], $this->operador()['cab'])
            ->assertStatus(409)->assertJsonPath('titulo', 'Falta la evidencia.');
    }

    // ---------- Alta y edición desde el administrador ----------

    public function test_el_administrador_crea_un_producto_con_codigo_correlativo(): void
    {
        $cab = $this->admin()['cab'];
        $this->getJson('/productos/proximo-codigo', $cab)->assertExactJson(['codigo' => 'PRD-055']);

        $creado = $this->postJson('/productos', [
            'nombre' => 'Lápiz', 'barras' => '7861234500071', 'categoria' => 'Suministros', 'bodegaId' => 4, 'minimo' => 3, 'stock' => 12,
        ], $cab)->assertOk();
        $puesto = $this->getJson('/productos/'.$creado->json('id'), $cab)->json();
        $this->assertSame(['PRD-055', 12, 1], [$puesto['codigo'], $puesto['stock'], $puesto['activo']]);

        $this->patchJson('/productos/'.$creado->json('id').'/activo', ['activo' => false], $cab)->assertOk();
        $this->assertSame(0, $this->getJson('/productos/'.$creado->json('id'), $cab)->json('activo'));
    }

    public function test_el_administrador_crea_un_usuario_y_este_puede_entrar(): void
    {
        $admin = $this->admin();
        $creado = $this->postJson('/usuarios', [
            'nombre' => 'Pedro Gil', 'correo' => 'pgil@uleam.edu.ec', 'clave' => 'abc123', 'rol' => 'Operador', 'bodegaId' => self::B,
        ], $admin['cab'])->assertOk();

        $pedro = $this->sesion('pgil@uleam.edu.ec', 'abc123');
        $this->assertSame('Bodega B', $pedro['usuario']['bodega']);

        // la contraseña quedó hasheada: no se guardó ni se devuelve el texto plano
        $guardado = $this->getJson('/usuarios/'.$creado->json('id'), $admin['cab'])->json();
        $this->assertArrayNotHasKey('clave', $guardado);
        $this->assertStringStartsWith('$2y$', \DB::table('usuarios')->where('id', $creado->json('id'))->value('clave'));
    }

    public function test_crear_bodega_y_programar_un_conteo_por_http(): void
    {
        $cab = $this->admin()['cab'];
        $this->postJson('/bodegas', ['nombre' => 'Bodega E', 'categoria' => 'Herramientas', 'pasillos' => 2, 'estantes' => 3, 'niveles' => 2], $cab)
            ->assertOk();
        $this->postJson('/conteos/alcance', ['bodegaId' => self::C, 'alcance' => 'toda'], $cab)
            ->assertOk()->assertExactJson(['productos' => 6, 'estantes' => 6]);

        // mañana de 9 a 11, toda la bodega C con Juan
        $manana = \App\Logica\Inventario::fecha($this->ahora)->addDay()->setTime(9, 0);
        $hecho = $this->postJson('/conteos', [
            'bodegaId' => self::C, 'responsableId' => self::JUAN, 'alcance' => 'toda',
            'inicio' => (int) $manana->getTimestampMs(), 'fin' => (int) $manana->addHours(2)->getTimestampMs(),
        ], $cab)->assertOk();
        $this->assertSame(6, $hecho->json('productos'));
        $this->deleteJson('/conteos/'.$hecho->json('id'), [], $cab)->assertOk();
        $this->getJson('/conteos/'.$hecho->json('id'), $cab)->assertStatus(404);
    }

    public function test_restablecer_vuelve_a_los_datos_de_ejemplo(): void
    {
        $cab = $this->admin()['cab'];
        // se mueve algo…
        $this->postJson('/reportes/2/aprobar', [], $cab)->assertOk();
        $this->assertSame(9, $this->getJson('/productos/'.self::CEREAL, $cab)->json('stock'));

        $this->postJson('/restablecer', [], $cab)->assertOk();
        // …y vuelve a su valor del seed (el token sigue sirviendo: el admin se vuelve a sembrar con id 1)
        $this->assertSame(12, $this->getJson('/productos/'.self::CEREAL, $cab)->json('stock'));
        $this->assertSame(40, $this->getJson('/productos/'.self::MONITOR, $cab)->json('stock'));
    }

    // ---------- Cantidades fuera de rango (antes daban 500) ----------

    public function test_una_cantidad_contada_fuera_de_rango_da_su_alerta_y_no_un_500(): void
    {
        $cab = $this->operador()['cab'];
        foreach (['2147483648', '999999999999999999999'] as $valor) {
            // JSON crudo: el número enorme tiene que llegar tal cual al servidor
            $r = $this->linea($cab, '{"productoId": 8, "contado": '.$valor.', "observacion": "muchísimos"}');
            $this->assertSame(409, $r->status(), "{$valor} → {$r->status()} {$r->getContent()}");
            $this->assertSame('Cantidad no válida', $r->json('titulo'));
        }

        // el tope exacto sí se acepta
        $this->linea($cab, '{"productoId": 8, "contado": 2147483647, "observacion": "inventario mágico"}')->assertOk();

        // y un negativo sigue dando la alerta de siempre, no un 422
        $this->linea($cab, '{"productoId": 8, "contado": -5}')->assertStatus(409)->assertJsonPath('titulo', 'Campos incompletos.');
    }

    private function linea(array $cab, string $json): TestResponse
    {
        return $this->call('POST', '/conteos/2/lineas', [], [], [], $this->transformHeadersToServerVars($cab + [
            'Content-Type' => 'application/json', 'Accept' => 'application/json',
        ]), $json);
    }

    public function test_unidades_fuera_de_rango_en_un_reporte(): void
    {
        // con sinTope (conteo ciego) no hay stock que frene el número: lo frena el tope
        $this->postJson('/reportes', [
            'productoId' => 18, 'tipo' => 'Dañado', 'unidades' => 9_999_999_999, 'descripcion' => 'x', 'foto' => '/fotos/a.jpg', 'sinTope' => true,
        ], $this->operador()['cab'])->assertStatus(409)->assertJsonPath('titulo', 'Unidades no válidas');
    }

    public function test_stock_y_minimo_fuera_de_rango_en_un_producto(): void
    {
        $cab = $this->admin()['cab'];
        $base = ['nombre' => 'Prueba', 'barras' => '7861234566665', 'categoria' => 'Suministros', 'bodegaId' => 4];
        foreach (['stock', 'minimo'] as $campo) {
            $this->postJson('/productos', $base + [$campo => 99_999_999_999], $cab)
                ->assertStatus(409)->assertJsonPath('titulo', 'Cantidad no válida');
        }
    }

    public function test_un_id_absurdo_da_422_y_no_llega_a_la_base(): void
    {
        $cab = $this->admin()['cab'];
        $enorme = '999999999999999999999999';
        $this->getJson("/conteos/{$enorme}", $cab)->assertStatus(422);
        $this->getJson("/productos/{$enorme}", $cab)->assertStatus(422);
        $this->getJson("/tablero/mapa/{$enorme}", $cab)->assertStatus(422);
        $this->getJson('/conteos/abc', $cab)->assertStatus(422);
        $this->call('POST', '/conteos/alcance', [], [], [], $this->transformHeadersToServerVars($cab + ['Content-Type' => 'application/json', 'Accept' => 'application/json']),
            '{"bodegaId": 1, "alcance": "seleccion", "seleccion": ['.$enorme.']}')->assertStatus(422);
    }
}
