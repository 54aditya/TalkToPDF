FROM node:20-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace

COPY package*.json ./

RUN npm install

COPY . .

RUN mkdir -p uploads

EXPOSE 8000

CMD ["npm", "start"]
