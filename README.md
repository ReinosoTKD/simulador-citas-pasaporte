# Turno Libre

Simulador local y ficticio de reserva de citas para pasaporte. Participa contra bots simulados en una carrera por un número limitado de turnos, o conecta tu propio cliente a la API local.

> **Solo para pruebas:** no es un servicio gubernamental. Usa únicamente datos inventados con el formato de prueba indicado; no introduzcas información personal real. Los datos no se guardan en disco.

## Requisitos

- Node.js 20 o posterior

## Ejecutar

```sh
npm start
```

Abre <http://localhost:3000>. La ronda comienza al iniciar el servidor; los bots intentarán reservar durante los primeros 35 segundos. Pulsa **Reiniciar ronda** para empezar otra partida.

## Datos de prueba

- Nombre completo: al menos dos palabras, por ejemplo `Ada Ejemplo`.
- Documento ficticio: `TEST-` seguido de 4 a 10 letras o números, por ejemplo `TEST-A123`.
- Provincia: selecciona una de las opciones del formulario.

El servidor valida los datos, impide reutilizar un documento en la misma ronda y asigna cada turno de forma atómica. No se acepta más de una reserva por documento.

## API local

- `GET /api/status` — cupos, reservas y actividad reciente.
- `POST /api/reservations` — reserva con JSON: `{"fullName":"Ada Ejemplo","document":"TEST-A123","province":"Pichincha"}`.
- `POST /api/reset` — reinicia la ronda y los bots.

Las respuestas de estado no exponen los nombres ni documentos enviados. Esta API es deliberadamente sencilla y no está diseñada para desplegarse en internet.

## Pruebas

```sh
npm test
```
