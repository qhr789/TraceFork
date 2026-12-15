FROM node:22-alpine
WORKDIR /opt/tracefork
COPY --chown=node:node package.json server.js coach.js ./
COPY --chown=node:node src ./src
COPY --chown=node:node assets ./assets
ENV TRACEFORK_DOCKER=1 PORT=4173
USER node
EXPOSE 4173
CMD ["node","server.js"]
