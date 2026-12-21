FROM otel/opentelemetry-collector-contrib:0.167.0@sha256:f563e1c93442c64c14b6922c9ec92ef611b74af509987e17014e685d64f2b8d0
COPY infrastructure/maintenance/collector /config/
COPY LICENSE /usr/share/licenses/envoyos/LICENSE
CMD ["--config=/config/base.yaml", "--config=/config/axiom.yaml"]
