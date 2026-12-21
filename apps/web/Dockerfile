FROM node:24-slim
WORKDIR /app
COPY apps/web/package*.json ./
RUN npm ci
COPY apps/web .
RUN npm run build
CMD ["sh","-c","exec npm start -- -p ${PORT:-3000}"]
