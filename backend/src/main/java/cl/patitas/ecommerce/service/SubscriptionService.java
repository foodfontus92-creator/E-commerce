package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Subscription;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.dto.SubscriptionDtos.SubscriptionResponse;
import cl.patitas.ecommerce.dto.SubscriptionDtos.UpdateSubscriptionRequest;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.SubscriptionRepository;
import cl.patitas.ecommerce.security.SecurityUser;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final DtoMapper dtoMapper;

    public SubscriptionService(SubscriptionRepository subscriptionRepository, DtoMapper dtoMapper) {
        this.subscriptionRepository = subscriptionRepository;
        this.dtoMapper = dtoMapper;
    }

    @Transactional(readOnly = true)
    public List<SubscriptionResponse> getMySubscriptions(UUID userId) {
        return subscriptionRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .map(dtoMapper::toSubscriptionResponse)
            .toList();
    }

    @Transactional
    public SubscriptionResponse updateSubscription(
        UUID subscriptionId,
        SecurityUser currentUser,
        UpdateSubscriptionRequest request
    ) {
        Subscription sub = subscriptionRepository.findById(subscriptionId)
            .orElseThrow(() -> new ResourceNotFoundException("Suscripción no encontrada."));

        boolean isAdmin = currentUser != null && currentUser.getRole() == Role.ROLE_ADMIN;
        if (!isAdmin && (currentUser == null || !sub.getUser().getId().equals(currentUser.getId()))) {
            throw new AccessDeniedException("No tienes permiso para modificar esta suscripción.");
        }

        if (request.frequencyDays() != null) {
            sub.setFrequencyDays(request.frequencyDays());
        }
        if (request.preferredDeliveryDay() != null) {
            sub.setPreferredDeliveryDay(request.preferredDeliveryDay());
        }
        if (request.active() != null) {
            sub.setActive(request.active());
        }

        Subscription saved = subscriptionRepository.save(sub);
        return dtoMapper.toSubscriptionResponse(saved);
    }
}
