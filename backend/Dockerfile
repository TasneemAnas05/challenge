FROM php:8.3-cli-alpine

RUN apk add --no-cache \
        sqlite-dev \
        libzip-dev \
        oniguruma-dev \
        icu-dev \
        libpng-dev \
        libjpeg-turbo-dev \
        freetype-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j$(nproc) \
        pdo_sqlite \
        zip \
        mbstring \
        intl \
        gd

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app

COPY composer.json composer.lock ./
RUN composer install --no-interaction --no-scripts --no-progress --prefer-dist

COPY . .
RUN composer dump-autoload --optimize \
    && mkdir -p var/cache var/log

EXPOSE 8000

CMD ["sh", "-c", "php bin/console cache:clear; if [ ! -f var/data_${APP_ENV:-dev}.db ]; then php bin/console app:seed --no-interaction; fi; php -S 0.0.0.0:8000 -t public"]
