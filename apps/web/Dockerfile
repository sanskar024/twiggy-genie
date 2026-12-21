FROM node:24-slim
WORKDIR /app
COPY apps/web .
RUN npm ci && npm run build
CMD ["sh","-c","exec npm start -- -p ${PORT:-3000}"]
