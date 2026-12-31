# Workflow API · technical demonstration

A compact Node.js HTTP API illustrating validation, reporting, state transitions and optimistic version checks. It uses only the standard library and stores temporary records in memory. All input examples are invented. This is not a production application; authentication, persistence and audit retention would need to be designed before deployment.

## Run (Node.js 20+)
```sh
npm test
npm start
```

The server binds to localhost. In another terminal:

```sh
curl http://127.0.0.1:8080/health
curl -X POST http://127.0.0.1:8080/reports -H 'Content-Type: application/json' \
  -d '{"scores":[{"category":"A","value":80},{"category":"A","value":90}]}'
curl -X POST http://127.0.0.1:8080/records -H 'Content-Type: application/json' \
  -d '{"title":"Example record"}'
curl -X POST http://127.0.0.1:8080/records/DEMO-0001/transition -H 'Content-Type: application/json' \
  -d '{"state":"review","version":1}'
```

## API behavior
- 400 malformed or unexpected JSON
- 404 missing record
- 409 stale version
- 415 unsupported request media type
- 422 invalid input or transition
- 201 created record with Location header

Valid transitions: draft → review; review → draft or approved; approved → archived.
The test suite covers invalid scores, transitions, stale writes, concurrent updates and HTTP responses.
