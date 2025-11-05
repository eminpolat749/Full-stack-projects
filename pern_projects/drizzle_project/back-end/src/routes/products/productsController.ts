import { Request, Response } from "express";


export function listProducts(req: Request, res: Response) {
    res.send('the list of the products');
}

export function getProductById(req: Request, res: Response) {
    res.send('a product');
}

export function createProduct(req: Request, res: Response) {
    console.log(req.body);
    res.send('create product');
}

export function updateProduct(req: Request, res: Response) {
    res.send('update product');
}

export function deleteProduct(req: Request, res: Response) {
    res.send('delete product');
}