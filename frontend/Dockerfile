FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ARG VITE_API_URL=http://localhost:8080/api/v1
ARG VITE_STORE_WHATSAPP=56987654321
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_STORE_WHATSAPP=$VITE_STORE_WHATSAPP
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
