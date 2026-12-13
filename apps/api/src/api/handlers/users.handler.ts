import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Static } from '@sinclair/typebox';
import type { IUsersService } from '../../services/interfaces/IUsersService.js';
import type { AddressParamsSchema, PaginationQuerySchema } from '../schemas/users.schema.js';

export class UsersHandler {
    constructor(private readonly usersService: IUsersService) {}

    getPositions = async (
        request: FastifyRequest<{ Params: Static<typeof AddressParamsSchema> }>,
        reply: FastifyReply
    ) => {
        try {
            const data = await this.usersService.getPositions(request.params.address);
            return { success: true, data };
        } catch (err) {
            // A failed chain read must not look like "no positions".
            request.log.error({ err }, 'Failed to read user positions from chain');
            return reply.code(502).send({ success: false, error: 'Could not read positions from the chain' });
        }
    };

    getHealthFactor = async (
        request: FastifyRequest<{ Params: Static<typeof AddressParamsSchema> }>,
        reply: FastifyReply
    ) => {
        try {
            const data = await this.usersService.getHealthFactor(request.params.address);
            return { success: true, data };
        } catch (err) {
            // Reverts when a price feed is stale for an indebted account; report it instead of "unknown".
            request.log.error({ err }, 'Failed to read health factor from chain');
            return reply.code(502).send({ success: false, error: 'Could not read the health factor from the chain' });
        }
    };

    getHistory = async (
        request: FastifyRequest<{
            Params: Static<typeof AddressParamsSchema>;
            Querystring: Static<typeof PaginationQuerySchema>;
        }>,
        reply: FastifyReply
    ) => {
        // Number() coercion handles both cases: schema-coerced numbers (production)
        // and raw query strings (test injection without schema).
        const page = Number(request.query.page ?? 1);
        const limit = Number(request.query.limit ?? 20);
        try {
            const result = await this.usersService.getHistory(request.params.address, page, limit);
            return { success: true, ...result };
        } catch (err) {
            request.log.error({ err }, 'Failed to read user history');
            return reply.code(500).send({ success: false, error: 'Could not read history' });
        }
    };
}
