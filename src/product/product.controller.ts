import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';
import type { Page } from '../common/pagination.js';
import { UuidParamPipe } from '../common/validation.js';
import { CreateProductDto, UpdateProductDto } from './product.dto.js';
import {
  PRODUCTS_PATH,
  ProductService,
  type ProductView,
} from './product.service.js';

/** The caller's id; the global guard has already rejected requests without a valid token. */
const actor = (req: AuthenticatedRequest): string => req.user!.id;

/** Any authenticated user (`user` or `admin`) may use every operation (A.1). */
@Controller('products')
export class ProductController {
  constructor(private readonly products: ProductService) {}

  @Get()
  listProducts(
    @Query() query: Record<string, unknown>,
  ): Promise<Page<ProductView>> {
    return this.products.list(query);
  }

  @Post()
  async createProduct(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateProductDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ProductView> {
    const created = await this.products.create(actor(req), body);
    res.status(201).location(`${PRODUCTS_PATH}/${created.id}`);
    return created;
  }

  @Get(':id')
  getProduct(@Param('id', UuidParamPipe) id: string): Promise<ProductView> {
    return this.products.get(id);
  }

  @Patch(':id')
  updateProduct(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
    @Body() body: UpdateProductDto,
  ): Promise<ProductView> {
    return this.products.update(actor(req), id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async deleteProduct(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidParamPipe) id: string,
  ): Promise<void> {
    await this.products.remove(actor(req), id);
  }
}
