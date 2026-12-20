"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const common_1 = require("@nestjs/common");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.use((0, cookie_parser_1.default)());
    app.enableCors({
        origin: process.env.WEB_ORIGIN?.split(',').map((s) => s.trim()) ?? 'http://localhost:3000',
        credentials: true,
    });
    app.useGlobalPipes(new common_1.ValidationPipe({ whitelist: true, transform: true }));
    // Render provides PORT; locally we fall back to API_PORT / 4000.
    const port = process.env.PORT ?? process.env.API_PORT ?? 4000;
    await app.listen(port, '0.0.0.0');
    console.log(`Brigether API on :${port}`);
}
bootstrap();
