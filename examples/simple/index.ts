import { AstCodeSplitter } from '../../src/ast';
import * as path from 'path';

async function main() {
  const splitter = new AstCodeSplitter();

  const chunks = await splitter.parseAndSplitFile(path.join(__dirname, 'files/ast.ts'));

  console.log(chunks);
}

main().catch(console.error);
