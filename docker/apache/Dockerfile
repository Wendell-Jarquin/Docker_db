FROM php:8.3-apache

# Extensiones y herramientas típicas de un entorno Laragon
RUN apt-get update && apt-get install -y --no-install-recommends \
        libfreetype6-dev \
        libjpeg62-turbo-dev \
        libpng-dev \
        libwebp-dev \
        libzip-dev \
        libicu-dev \
        libonig-dev \
        libxml2-dev \
        libxslt1-dev \
        default-mysql-client \
        git \
        unzip \
        zip \
        curl \
        nano \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" \
        pdo_mysql \
        mysqli \
        gd \
        zip \
        intl \
        mbstring \
        bcmath \
        exif \
        opcache \
        xsl \
        soap \
    && a2enmod rewrite headers expires vhost_alias remoteip deflate \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Composer, igual que en Laragon
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

EXPOSE 80
