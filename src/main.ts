import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger/OpenAPI Setup
  const config = new DocumentBuilder()
    .setTitle('Bank Backend API')
    .setDescription('API für Bankdaten-Verarbeitung')
    .setVersion('1.0')
    .addTag('persons', 'Personen-Verwaltung')
    .addTag('accounts', 'Bankkonten-Verwaltung')
    .addTag('processing', 'Prozess-Ausführung')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
  console.log(`Swagger UI available at: http://localhost:${port}/api`);
}
void bootstrap();
