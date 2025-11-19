import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export default registerAs(
  'database',
  (): TypeOrmModuleOptions => ({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'bankuser',
    password: process.env.DB_PASSWORD || 'bankpass',
    database: process.env.DB_DATABASE || 'bankdb',
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
    synchronize: true, // Temporär für Entwicklung, später auf Migrations umstellen
    logging: process.env.NODE_ENV === 'development',
  }),
);

