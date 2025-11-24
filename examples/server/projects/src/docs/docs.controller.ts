import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiParam,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';
import { DocsService } from './docs.service';
import { CreateDocDto } from './dto/create-doc.dto';
import { UpdateDocDto } from './dto/update-doc.dto';

@ApiTags('docs')
@Controller('docs')
export class DocsController {
  constructor(private readonly docsService: DocsService) {}

  @Post()
  @ApiOperation({
    summary: '创建文档',
    description: '根据任务 ID 创建文档',
  })
  @ApiResponse({ status: 201, description: '文档创建成功' })
  @ApiResponse({ status: 400, description: '请求参数错误' })
  create(@Body() createDocDto: CreateDocDto) {
    return this.docsService.create(createDocDto);
  }

  @Get('packages')
  @ApiOperation({
    summary: '获取包列表',
    description: '获取所有已生成文档的包列表',
  })
  @ApiResponse({ status: 200, description: '返回包列表' })
  async getPackageList() {
    return this.docsService.findAll();
  }

  @Get('components')
  @ApiOperation({
    summary: '获取组件列表',
    description: '根据包名获取该包下的所有组件列表',
  })
  @ApiQuery({ name: 'packageName', required: true, description: '包名' })
  @ApiResponse({ status: 200, description: '返回组件列表' })
  @ApiResponse({ status: 404, description: '包不存在' })
  findOne(@Query('packageName') packageName: string) {
    return this.docsService.findOne(packageName);
  }

  @Get('detail')
  @ApiOperation({
    summary: '获取组件文档内容',
    description: '根据包名和组件名获取组件的详细文档内容',
  })
  @ApiQuery({ name: 'packageName', required: true, description: '包名' })
  @ApiQuery({ name: 'componentName', required: true, description: '组件名' })
  @ApiResponse({ status: 200, description: '返回组件文档内容' })
  @ApiResponse({ status: 404, description: '组件不存在' })
  findOneFile(
    @Query('packageName') packageName: string,
    @Query('componentName') componentName: string,
  ) {
    return this.docsService.findOneFile(packageName, componentName);
  }

  @Patch()
  @ApiOperation({
    summary: '更新文档',
    description: '更新指定包名和组件名的文档',
  })
  @ApiBody({ type: UpdateDocDto, description: '更新文档请求体' })
  @ApiResponse({ status: 200, description: '文档更新成功' })
  @ApiResponse({ status: 404, description: '文档不存在' })
  update(@Body() updateDocDto: UpdateDocDto) {
    return this.docsService.update(updateDocDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除文档', description: '删除指定 ID 的文档' })
  @ApiParam({ name: 'id', description: '文档 ID' })
  @ApiResponse({ status: 200, description: '文档删除成功' })
  @ApiResponse({ status: 404, description: '文档不存在' })
  remove(@Param('id') id: string) {
    return this.docsService.remove(+id);
  }
}
