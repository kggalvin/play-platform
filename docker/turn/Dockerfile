FROM coturn/coturn:4.6-alpine
# Config template + entrypoint inject the static auth secret at runtime.
# Invoke via sh instead of chmod so the build does not need to mutate file
# modes. Keep the image's default flag-style CMD; the upstream entrypoint
# prepends `turnserver` when the first arg starts with '-'.
COPY turnserver.conf.tpl /etc/coturn/turnserver.conf.tpl
COPY entrypoint.sh /entrypoint.sh
USER root
ENTRYPOINT ["/bin/sh", "/entrypoint.sh"]
CMD ["--log-file=stdout"]