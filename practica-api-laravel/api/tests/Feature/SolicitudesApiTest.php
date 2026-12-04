<?php

namespace Tests\Feature;

use Tests\TestCase;

class SolicitudesApiTest extends TestCase
{
    public function test_devuelve_las_solicitudes_en_json(): void
    {
        $this->getJson('/api/solicitudes')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertJsonCount(6)
            ->assertJsonStructure([['id', 'asunto', 'estado']]);
    }
}
